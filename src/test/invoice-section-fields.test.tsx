import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ElementContent } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";

describe("invoice party sections", () => {
  it("shows To with the default fields and lets the user remove and reorder fields for this invoice", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "client")!;
    render(<ElementContent element={section} invoice={invoice} editable onRecipientFieldsChange={change} />);

    expect(screen.getByRole("heading", { name: "To" })).toBeInTheDocument();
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

    expect(screen.queryByRole("heading", { name: "ISSUER" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Add issuer field" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove logo field" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move logo field down" }));
    expect(change).toHaveBeenCalledWith(["name", "logo", "website", "email", "phone", "address", "registrationNumber"]);
  });

  it("starts with a minimal editable payment summary", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const onFieldChange = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "totals")!;
    render(<ElementContent element={section} invoice={invoice} editable onPaymentSummaryFieldsChange={change} onFieldChange={onFieldChange} />);
    expect(screen.getByText("Subtotal")).toBeInTheDocument();
    expect(screen.getByText("VAT 0%")).toBeInTheDocument();
    expect(screen.getByText("Total due")).toBeInTheDocument();
    expect(screen.queryByText("Discount")).not.toBeInTheDocument();
    expect(screen.queryByText("Currency")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Edit Payment summary label" })[0]!);
    const label = screen.getByRole("textbox", { name: "Payment summary label" });
    fireEvent.change(label, { target: { value: "Service subtotal" } });
    fireEvent.blur(label);
    expect(onFieldChange).toHaveBeenCalledWith("paymentSummaryLabel.subtotal", "Service subtotal");
    fireEvent.click(screen.getByRole("button", { name: "Remove taxes field" }));
    expect(change).toHaveBeenCalledWith(["subtotal", "total"]);
  });

  it("adds, edits, reorders, and removes custom payment summary rows", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const onFieldChange = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "totals")!;
    const view = render(<ElementContent element={section} invoice={invoice} editable onCustomPaymentSummaryChange={change} onFieldChange={onFieldChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Add custom row" }));
    expect(change).toHaveBeenLastCalledWith([expect.objectContaining({ label: "", value: "" })]);

    const rows = [{ id: "a", label: "PO", value: "42" }, { id: "b", label: "Reference", value: "R-1" }];
    view.rerender(<ElementContent element={section} invoice={{ ...invoice, customPaymentSummary: rows }} editable onCustomPaymentSummaryChange={change} onFieldChange={onFieldChange} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Edit Payment summary label" })[3]!);
    const label = screen.getByRole("textbox", { name: "Payment summary label" });
    fireEvent.change(label, { target: { value: "PO number" } });
    fireEvent.blur(label);
    expect(onFieldChange).toHaveBeenCalledWith("paymentSummary.a.label", "PO number");
    fireEvent.click(screen.getAllByRole("button", { name: "Move custom payment row down" })[0]!);
    expect(change).toHaveBeenLastCalledWith([rows[1], rows[0]]);
    fireEvent.click(screen.getAllByRole("button", { name: "Remove custom payment row" })[0]!);
    expect(change).toHaveBeenLastCalledWith([rows[1]]);
  });

  it("prefills editable default terms and lets users add, reorder, and remove them", () => {
    const invoice = createInvoice(initialData());
    const change = vi.fn();
    const section = invoice.elements.find((element) => element.kind === "terms")!;
    const onFieldChange = vi.fn();
    const { unmount: unmountDefaults } = render(<ElementContent element={section} invoice={invoice} editable onTermsChange={change} onFieldChange={onFieldChange} />);
    expect(invoice.terms.map(term => term.text)).toEqual([
      "Payment: Payment is due within 7 days of the invoice date.",
      "Service suspension: Non payment may result in suspension or removal of the implemented tracking service until the outstanding balance is settled.",
    ]);
    expect(screen.getByRole("heading", { name: "Terms & Conditions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add term" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add term" }));
    expect(change).toHaveBeenCalledWith([...invoice.terms, expect.objectContaining({ text: "" })]);
    unmountDefaults();
    const terms = [{ id: "a", text: "Payment due in 14 days" }, { id: "b", text: "Late payment fee applies" }];
    const { unmount } = render(<ElementContent element={section} invoice={{ ...invoice, terms }} editable onTermsChange={change} />);
    expect(screen.getAllByRole("button", { name: /Move term/ })).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Move term 2 up" }));
    expect(change).toHaveBeenCalledWith([terms[1], terms[0]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove term 1" }));
    expect(change).toHaveBeenLastCalledWith([terms[1]]);
    unmount();
  });
});
