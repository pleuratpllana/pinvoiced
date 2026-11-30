import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDeleteDialog } from "@/components/invoice/confirm-delete-dialog";

describe("ConfirmDeleteDialog", () => {
  it("identifies the item and only confirms when Delete is explicitly selected", () => {
    const onConfirm = vi.fn(() => true);
    const onOpenChange = vi.fn();
    render(<ConfirmDeleteDialog open onOpenChange={onOpenChange} title="Delete this invoice?" description="This cannot be undone." itemName="INV-0008 · Design" deleteLabel="Delete invoice" onConfirm={onConfirm} />);
    expect(screen.getByText("INV-0008 · Design")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete invoice" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
