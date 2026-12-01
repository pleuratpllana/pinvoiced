import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InvoiceDocument } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";

describe("invoice document layout", () => {
  it("shows editable invoice details, FBN, payment terms, instructions, and custom summary rows", () => {
    const data = initialData();
    data.business.name = "Studio";
    data.business.registrationNumber = "FBN-123";
    data.business.iban = "XK051212012345678906";
    const invoice = createInvoice(data);
    invoice.paymentInstructions = "Use the invoice number as the transfer reference";
    invoice.paymentTerms = 21;
    invoice.customPaymentSummary = [{ id: "custom-1", label: "Purchase order", value: "PO-42" }];

    render(<InvoiceDocument invoice={invoice} />);

    expect(screen.getByRole("heading", { name: "To" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Invoice" })).toBeInTheDocument();
    expect(screen.queryByText("ISSUER")).not.toBeInTheDocument();
    expect(screen.queryByText("BILL TO")).not.toBeInTheDocument();
    expect(screen.getAllByText("FBN-123").length).toBeGreaterThan(0);
    expect(screen.getByText("21 days")).toBeInTheDocument();
    expect(screen.getByText("Use the invoice number as the transfer reference")).toBeInTheDocument();
    expect(screen.getByText("Purchase order")).toBeInTheDocument();
    expect(screen.getByText("PO-42")).toBeInTheDocument();
  });
});
