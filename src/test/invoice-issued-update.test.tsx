import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { today, dueDate } from "@/lib/invoice/model";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

describe("existing issued invoice updates", () => {
  it("issues a draft with a durable status and issue dates", async () => {
    window.localStorage.clear();
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() { store = useStudio(); return null; }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    let draft!: NonNullable<ReturnType<typeof store.newInvoice>>;
    act(() => {
      const result = store.newInvoice();
      if (!result) throw new Error("Invoice should be saved before it is returned.");
      draft = result;
    });
    await act(async () => { await store.issueInvoice(draft); });

    const issued = store.data.invoices.find(invoice => invoice.id === draft.id)!;
    expect(issued.status).toBe("Sent");
    expect(issued.statusOverride).toBe("Unpaid");
    expect(issued.issueDate).toBe(today());
    expect(issued.dueDate).toBe(dueDate(today(), draft.paymentTerms));
    expect(issued.issuedAt).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}").invoices[0]).toMatchObject({
      id: draft.id,
      status: "Sent",
      statusOverride: "Unpaid",
      issueDate: today(),
    });
  });

  it("saves edited invoice number and dates while preserving identity and recording revisions", async () => {
    window.localStorage.clear();
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() {
      store = useStudio();
      return null;
    }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    let draft!: NonNullable<ReturnType<typeof store.newInvoice>>;
    act(() => {
      const result = store.newInvoice();
      if (!result) throw new Error("Invoice should be saved before it is returned.");
      draft = result;
    });
    const issuedAt = new Date().toISOString();
    const issued = { ...draft, status: "Sent" as const, issuedAt };
    act(() => {
      expect(store.replace({ ...store.data, invoices: [issued] })).toBe(true);
    });

    const amended = {
      ...issued,
      number: "INV-UPDATED-01",
      issueDate: "2025-03-10",
      dueDate: "2025-04-10",
      items: [{ id: "revised-item", description: "Revised design", detail: "", quantity: 1, price: 100 }],
      status: "Draft" as const,
    };
    act(() => { expect(store.updateIssued(amended)).toBe(true); });
    const saved = store.data.invoices.find(invoice => invoice.id === draft.id)!;
    expect(saved).toMatchObject({ status: "Sent", id: draft.id, number: "INV-UPDATED-01", issueDate: "2025-03-10", dueDate: "2025-04-10", issuedAt });
    expect(saved.items[0]?.description).toBe("Revised design");
    expect(JSON.parse(saved.revisions?.[0]?.snapshot ?? "{}")).toMatchObject({ items: draft.items, status: "Sent" });
    const reloaded = JSON.parse(window.localStorage.getItem("personal-invoice-studio.v1.test-user") ?? "{}");
    expect(reloaded.invoices).toHaveLength(1);
    expect(reloaded.invoices[0]).toMatchObject({ id: draft.id, number: "INV-UPDATED-01", issueDate: "2025-03-10", dueDate: "2025-04-10" });

    let copy!: ReturnType<typeof store.duplicateInvoice>;
    act(() => { copy = store.duplicateInvoice(draft.id); });
    expect(copy).toMatchObject({ status: "Draft", items: amended.items, payments: [], paymentMethod: amended.paymentMethod, paymentInstructions: amended.paymentInstructions });
    expect(copy?.id).not.toBe(draft.id);
    expect(copy?.number).not.toBe(draft.number);
  });
});
