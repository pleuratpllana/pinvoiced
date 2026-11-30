import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InvoiceDocument } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";

describe("invoice document layout", () => {
  it("uses the compact reference headings and omits payment instructions and top-level terms", () => {
    const data = initialData();
    data.business.name = "Studio";
    data.business.iban = "XK051212012345678906";
    const invoice = createInvoice(data);
    invoice.paymentInstructions = "Use the invoice number as the transfer reference";

    render(<InvoiceDocument invoice={invoice} />);

    expect(screen.getByRole("heading", { name: "To" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Invoice" })).toBeInTheDocument();
    expect(screen.queryByText("ISSUER")).not.toBeInTheDocument();
    expect(screen.queryByText("BILL TO")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment terms")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment instructions")).not.toBeInTheDocument();
    expect(screen.queryByText("Use the invoice number as the transfer reference")).not.toBeInTheDocument();
  });
});
