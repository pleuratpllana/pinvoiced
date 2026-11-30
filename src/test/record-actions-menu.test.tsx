import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { RecordActionsMenu } from "@/components/invoice/record-actions-menu";

describe("RecordActionsMenu", () => {
  it("opens with accessible actions, runs the chosen action, and closes", async () => {
    const edit = vi.fn();
    const duplicate = vi.fn();
    const remove = vi.fn();
    render(<RecordActionsMenu label="invoice INV-0001" actions={[
      { label: "Edit", icon: <Pencil size={15} />, onSelect: edit },
      { label: "Duplicate", icon: <Copy size={15} />, onSelect: duplicate },
      { label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: remove },
    ]} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Actions for invoice INV-0001" }), { key: "ArrowDown" });
    expect(await screen.findByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Duplicate" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Duplicate" }));
    expect(duplicate).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(edit).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("closes when dismissed without running an action", async () => {
    const edit = vi.fn();
    render(<RecordActionsMenu label="client Acme" actions={[{ label: "Edit", icon: <Pencil size={15} />, onSelect: edit }]} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Actions for client Acme" }), { key: "ArrowDown" });
    expect(await screen.findByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menuitem", { name: "Edit" }), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(edit).not.toHaveBeenCalled();
  });
});
