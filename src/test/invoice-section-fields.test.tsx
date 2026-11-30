import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ElementContent } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";

describe("invoice party sections", () => {
  it("shows BILL TO defaults and lets the user remove and reorder fields for this invoice", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "client")!;
    render(<ElementContent element={section} invoice={invoice} editable onRecipientFieldsChange={change} />);

    expect(screen.getByRole("heading", { name: "BILL TO" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Company name" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Website URL" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Email address" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Phone number" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Address" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove website field" }));
    expect(change).toHaveBeenCalledWith(["company", "email", "phone", "address"]);
    fireEvent.click(screen.getByRole("button", { name: "Move address field up" }));
    expect(change).toHaveBeenLastCalledWith(["company", "website", "email", "address", "phone"]);
  });

  it("keeps the invoice logo as a removable and reorderable issuer field", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "business")!;
    render(<ElementContent element={section} invoice={invoice} editable onIssuerFieldsChange={change} />);

    expect(screen.getByRole("heading", { name: "ISSUER" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove logo field" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move logo field down" }));
    expect(change).toHaveBeenCalledWith(["name", "logo", "website", "email", "phone", "address"]);
  });
});
