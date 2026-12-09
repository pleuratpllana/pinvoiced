import { fireEvent, render, screen, within } from "@testing-library/react";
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
  beforeEach(() => {
    signOut.mockReset();
    window.localStorage.removeItem("pinvoiced-sidebar-collapsed");
  });

  it("uses the repository-hosted brand mark in the sidebar", () => {
    render(<AppShell><div>Workspace content</div></AppShell>);
    expect(screen.getByRole("link", { name: "Pinvoiced home" }).querySelector("img")).toHaveAttribute("src", "/favicon.png");
  });

  it("shows a compact account dropdown with only Profile and Sign Out", () => {
    render(<AppShell><div>Workspace content</div></AppShell>);

    expect(screen.queryByText(/your studio/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/about your studio/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Synced")).not.toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("button", { name: "Account menu for Ada Lovelace" }), { key: "ArrowDown" });
    const menu = screen.getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map(item => item.textContent?.trim())).toEqual(["Profile", "Sign Out"]);
    const profileItem = within(menu).getByRole("menuitem", { name: "Profile" });
    expect(profileItem).toHaveAttribute("href", "/profile");
    expect(profileItem).toHaveClass("cursor-pointer");
    expect(profileItem.querySelector("svg.lucide-user-round")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Sign Out" })).toHaveClass("cursor-pointer");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Sign Out" }));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("keeps the collapse toggle state accessible through the animation", () => {
    const { container } = render(<AppShell><div>Workspace content</div></AppShell>);
    const collapse = screen.getByRole("button", { name: "Collapse navigation" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(collapse).toHaveAttribute("aria-controls", "primary-navigation");
    expect(collapse.closest(".header-leading")).toBeInTheDocument();
    expect(container.querySelector(".nav-bottom .nav-collapse-button")).not.toBeInTheDocument();

    fireEvent.click(collapse);
    expect(container.querySelector(".app-shell")).toHaveClass("nav-collapsed");
    expect(screen.getByRole("button", { name: "Expand navigation" })).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "Expand navigation" }));
    expect(container.querySelector(".app-shell")).not.toHaveClass("nav-collapsed");
  });

  it("restores the last collapse preference when the shell mounts again", () => {
    const firstMount = render(<AppShell><div>Workspace content</div></AppShell>);
    fireEvent.click(screen.getByRole("button", { name: "Collapse navigation" }));
    expect(window.localStorage.getItem("pinvoiced-sidebar-collapsed")).toBe("true");
    firstMount.unmount();

    const secondMount = render(<AppShell><div>Workspace content</div></AppShell>);
    expect(secondMount.container.querySelector(".app-shell")).toHaveClass("nav-collapsed");

    fireEvent.click(screen.getByRole("button", { name: "Expand navigation" }));
    expect(window.localStorage.getItem("pinvoiced-sidebar-collapsed")).toBe("false");
    secondMount.unmount();

    const thirdMount = render(<AppShell><div>Workspace content</div></AppShell>);
    expect(thirdMount.container.querySelector(".app-shell")).not.toHaveClass("nav-collapsed");
  });
});
