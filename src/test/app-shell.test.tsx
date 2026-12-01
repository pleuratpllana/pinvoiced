import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { AppShell } from "@/components/invoice/shell";

const { signOut, navigate } = vi.hoisted(() => ({ signOut: vi.fn(), navigate: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode; [key: string]: unknown }) => <a href={to} {...props}>{children}</a>,
  useNavigate: () => navigate,
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: "/" } }),
}));
vi.mock("@/lib/invoice/store", () => ({
  useStudio: () => ({
    storageError: "",
    user: { email: "ada@example.test", user_metadata: { full_name: "Ada Lovelace" } },
    cloudStatus: "synced",
    signOut,
    data: { invoices: [], clients: [] },
  }),
}));

describe("AppShell account navigation", () => {
  beforeEach(() => signOut.mockReset());

  it("removes the redundant studio links and integrates Profile and Sign out in the sidebar", () => {
    render(<AppShell><div>Workspace content</div></AppShell>);

    expect(screen.queryByText(/your studio/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/about your studio/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open profile" })).toHaveAttribute("href", "/profile");
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledOnce();
  });
});
