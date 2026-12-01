import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InvoiceStudio } from "@/components/invoice/studio";
import { StudioProvider, useStudio } from "@/lib/invoice/store";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
}));

import { toast } from "sonner";

function SeededStudio({ onReady }: { onReady: (id: string) => void }) {
  const store = useStudio();
  const [created, setCreated] = useState(false);
  useEffect(() => {
    if (!store.ready || created) return;
    const invoice = store.newInvoice();
    setCreated(true);
    onReady(invoice.id);
  }, [store.ready, created, onReady]);
  return null;
}

function NewDraftStudio({ onReady }: { onReady: (id: string) => void }) {
  const [invoiceId, setInvoiceId] = useState("");
  return (
    <StudioProvider>
      <SeededStudio onReady={(id) => { onReady(id); setInvoiceId(id); }} />
      {invoiceId && <InvoiceStudio invoiceId={invoiceId} />}
    </StudioProvider>
  );
}

describe("invoice studio autosave", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("silently saves changed draft data and restores it when reopened", async () => {
    let invoiceId = "";
    const onReady = (id: string) => { invoiceId = id; };
    const first = render(<NewDraftStudio onReady={onReady} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText("Snap"));
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "A temporary title" } });
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "Quietly autosaved" } });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}");
      expect(saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.name).toBe("Quietly autosaved");
    }, { timeout: 3000 });
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();

    first.unmount();
    render(<StudioProvider><InvoiceStudio invoiceId={invoiceId} /></StudioProvider>);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toHaveValue("Quietly autosaved"));
  });

  it("opens the browser PDF print flow using the rendered invoice document", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<NewDraftStudio onReady={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(document.querySelector(".print-document .invoice-document")).toBeInTheDocument();
    print.mockRestore();
  });

  it("saves an edited draft from the explicit Save Draft action", async () => {
    let invoiceId = "";
    render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByLabelText("Invoice name")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Invoice name"), { target: { value: "Explicitly saved draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}");
      expect(saved.invoices?.find((invoice: { id: string }) => invoice.id === invoiceId)?.name).toBe("Explicitly saved draft");
    });
  });

  it("issues a draft through the editor action", async () => {
    let invoiceId = "";
    render(<NewDraftStudio onReady={id => { invoiceId = id; }} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Issue Invoice" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Issue Invoice" }));

    await waitFor(() => {
      const issued = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1") ?? "{}").invoices
        ?.find((invoice: { id: string }) => invoice.id === invoiceId);
      expect(issued).toMatchObject({ status: "Sent", issueDate: expect.any(String), dueDate: expect.any(String) });
      expect(issued.issuedAt).toBeTruthy();
    });
  });
});
