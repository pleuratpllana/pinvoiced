import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InlineField } from "@/components/invoice/inline-field";

describe("inline invoice fields", () => {
  it("enters preview edit mode and commits a value with Enter", () => {
    const commit = vi.fn();
    render(
      <InlineField label="Business email" value="old@example.test" editable onCommit={commit} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Business email" }));
    const input = screen.getByRole("textbox", { name: "Business email" });
    fireEvent.change(input, { target: { value: "new@example.test" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(commit).toHaveBeenCalledWith("new@example.test");
  });

  it("discards an edit when Escape is pressed", () => {
    const commit = vi.fn();
    render(<InlineField label="Invoice number" value="INV-0001" editable onCommit={commit} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Invoice number" }));
    const input = screen.getByRole("textbox", { name: "Invoice number" });
    fireEvent.change(input, { target: { value: "INV-9999" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(commit).not.toHaveBeenCalled();
    expect(screen.getByText("INV-0001")).toBeInTheDocument();
  });

  it("keeps select values editable in place", () => {
    const commit = vi.fn();
    render(
      <InlineField
        label="Currency"
        value="EUR"
        editable
        options={[
          { value: "EUR", label: "Euro" },
          { value: "USD", label: "US dollar" },
        ]}
        onCommit={commit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit Currency" }));
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Currency" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "US dollar" }));
    expect(commit).toHaveBeenCalledOnce();
    expect(commit).toHaveBeenCalledWith("USD");
  });
});
