import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { elementStyle, invoicePdfFilename, InvoiceDocument } from "@/components/invoice/document";
import { createInvoice, initialData } from "@/lib/invoice/model";

describe("invoice document layout", () => {
  it("names exported PDFs from the invoice issue date and number", () => {
    expect(invoicePdfFilename({ issueDate: "2026-01-12", number: "15" })).toBe("12012026-15.pdf");
    expect(invoicePdfFilename({ issueDate: "2026-01-12", number: "INV/15" })).toBe("12012026-INV-15.pdf");
  });

  it("shows editable invoice details and payment information without duplicating payment terms", () => {
    const data = initialData();
    data.business.name = "Studio";
    data.business.registrationNumber = "FBN-123";
    data.business.iban = "XK051212012345678906";
    const invoice = createInvoice(data);
    invoice.elements.find(element => element.kind === "business")!.height = 300;
    invoice.paymentInstructions = "Use the invoice number as the transfer reference";
    invoice.paymentTerms = 21;
    invoice.customPaymentSummary = [{ id: "custom-1", label: "Purchase order", value: "PO-42" }];

    const { container } = render(<InvoiceDocument invoice={invoice} />);

    expect(screen.getByText("From")).toBeInTheDocument();
    expect(container.querySelector(".document-issuer-title")?.textContent).toBe("FromPleurat Pllana");
    expect(container.querySelector(".kind-business > .document-business > .document-section-heading")).toHaveStyle({ marginTop: "50px" });
    expect(screen.getByRole("heading", { name: "Pleurat Pllana" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "To" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Invoice" })).toBeInTheDocument();
    expect(screen.getByText("Quantity")).toBeInTheDocument();
    expect(screen.getByText("1", { selector: ".document-service-pricing-value *" })).toBeInTheDocument();
    expect(screen.getByText("unit")).toBeInTheDocument();
    expect(screen.getByText("Unit price")).toBeInTheDocument();
    expect(screen.queryByText("ISSUER")).not.toBeInTheDocument();
    expect(screen.queryByText("BILL TO")).not.toBeInTheDocument();
    expect(screen.getAllByText("FBN-123").length).toBeGreaterThan(0);
    expect(container.querySelector(".issuer-business-name strong")).toHaveTextContent("PSquared²");
    expect(container.querySelector(".issuer-business-name span")).toHaveTextContent("C");
    expect(container.querySelector(".kind-business")).toHaveStyle({ minHeight: "300px" });
    expect(screen.queryByText("21 days")).not.toBeInTheDocument();
    expect(screen.getByText("Use the invoice number as the transfer reference")).toBeInTheDocument();
    expect(screen.getByText("Purchase order")).toBeInTheDocument();
    expect(screen.getByText("PO-42")).toBeInTheDocument();
    expect(screen.getByText("Payment: Payment is due within 7 days of the invoice date.")).toBeInTheDocument();
    expect(screen.getByText("Service suspension: Non payment may result in suspension or removal of the implemented tracking service until the outstanding balance is settled.")).toBeInTheDocument();
  });

  it("updates saved PSquared sender snapshots in the shared invoice renderer", () => {
    const data = initialData();
    data.business.name = "PSquared";
    const invoice = createInvoice(data);

    const { container } = render(<InvoiceDocument invoice={invoice} />);

    expect(screen.getByRole("heading", { name: "Pleurat Pllana" })).toBeInTheDocument();
    expect(container.querySelector(".issuer-business-name strong")).toHaveTextContent("PSquared²");
    expect(container.querySelector(".issuer-business-name span")).toHaveTextContent("C");
    expect(screen.getByRole("heading", { name: "To" })).toBeInTheDocument();
  });

  it("keeps From aligned with To when the client section is moved", () => {
    const invoice = createInvoice(initialData());
    const clientElement = invoice.elements.find(element => element.kind === "client")!;
    clientElement.y = 138;

    const { container } = render(<InvoiceDocument invoice={invoice} />);
    const businessElement = invoice.elements.find(element => element.kind === "business")!;
    const fromHeading = container.querySelector<HTMLElement>(".kind-business > .document-business > .document-section-heading")!;

    expect(businessElement.y + businessElement.padding + 14 + Number.parseFloat(fromHeading.style.marginTop)).toBe(clientElement.y + clientElement.padding);
  });

  it("keeps text formatting in the shared document renderer and bounds logos to their original aspect ratio", () => {
    const invoice = createInvoice(initialData());
    const heading = invoice.elements.find(element => element.kind === "heading")!;
    Object.assign(heading, {
      fontSize: 28,
      fontWeight: 700,
      italic: true,
      underline: true,
      lineHeight: 1.2,
      letterSpacing: 0.4,
      align: "center",
      color: "#a12345",
    });
    invoice.business.logo = "data:image/png;base64,AA==";

    const style = elementStyle(heading);
    expect(style).toMatchObject({
      fontFamily: "Geist Variable, sans-serif",
      fontSize: 28,
      fontWeight: 700,
      fontStyle: "italic",
      textDecoration: "underline",
      lineHeight: 1.2,
      letterSpacing: 0.4,
      textAlign: "center",
      color: "#a12345",
    });

    const { container } = render(<InvoiceDocument invoice={invoice} />);
    const logoElement = invoice.elements.find(element => element.kind === "logo")!;
    expect(container.querySelector(".document-element.kind-logo")).toHaveStyle({ height: `${logoElement.height}px` });
    expect(container.querySelector(".invoice-logo-frame .custom-logo")).toBeInTheDocument();
  });
});
