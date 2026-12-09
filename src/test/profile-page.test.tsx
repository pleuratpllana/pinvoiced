import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfilePage } from "@/components/invoice/profile-page";

const { updateUser, reauthenticate, toast } = vi.hoisted(() => ({
  updateUser: vi.fn(),
  reauthenticate: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/invoice/store", () => ({
  useStudio: () => ({ user: { id: "user-1", email: "ada@example.test", user_metadata: { full_name: "Ada Lovelace", time_zone: "Europe/London", provider: "email" } } }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { updateUser, reauthenticate } } }));
vi.mock("sonner", () => ({ toast }));

describe("ProfilePage", () => {
  beforeEach(() => {
    updateUser.mockReset().mockResolvedValue({ error: null });
    reauthenticate.mockReset().mockResolvedValue({ error: null });
    toast.success.mockReset();
    toast.error.mockReset();
  });

  it("saves personal information and preferences to Supabase user metadata", async () => {
    render(<ProfilePage />);
    expect(screen.queryByLabelText(/Time zone/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Byron" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({
      data: { full_name: "Ada Byron", time_zone: "Europe/London", provider: "email" },
    }));
    expect(toast.success).toHaveBeenCalledWith("Profile saved");
  });

  it("requests an email change through Supabase's verification flow", async () => {
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ada.new@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Change email" }));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(
      { email: "ada.new@example.test" },
      { emailRedirectTo: `${window.location.origin}/profile` },
    ));
    expect(await screen.findByText(/Confirmation links were sent/)).toBeInTheDocument();
  });

  it("changes passwords only after the confirmation fields match", async () => {
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-secret-123" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "different-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(updateUser).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new-secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: "new-secret-123" }));
  });

  it("shows and hides each password with the shared visibility control", () => {
    render(<ProfilePage />);
    const newPassword = screen.getByLabelText("New password");
    expect(newPassword).toHaveAttribute("type", "password");
    fireEvent.click(screen.getAllByRole("button", { name: "Show password" })[0]!);
    expect(newPassword).toHaveAttribute("type", "text");
    fireEvent.click(screen.getAllByRole("button", { name: "Hide password" })[0]!);
    expect(newPassword).toHaveAttribute("type", "password");
  });

  it("requests and submits an email verification code when secure password change requires it", async () => {
    updateUser.mockReset()
      .mockResolvedValueOnce({ error: { code: "reauthentication_needed", message: "Reauthentication required" } })
      .mockResolvedValueOnce({ error: null });
    render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "new-secret-123" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "new-secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByLabelText("Verification code")).toBeInTheDocument();
    expect(reauthenticate).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(updateUser).toHaveBeenLastCalledWith({ password: "new-secret-123", nonce: "123456" }));
  });
});
