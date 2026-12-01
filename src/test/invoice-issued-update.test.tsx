import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StudioProvider, useStudio } from "@/lib/invoice/store";

describe("existing issued invoice updates", () => {
  it("preserves issued invoice identity and records revisions", async () => {
    window.localStorage.clear();
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() {
      store = useStudio();
      return null;
    }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    let draft!: ReturnType<typeof store.newInvoice>;
    act(() => { draft = store.newInvoice(); });
    const issuedAt = new Date().toISOString();
    const issued = { ...draft, status: "Sent" as const, issuedAt };
    act(() => {
      expect(store.replace({ ...store.data, invoices: [issued] })).toBe(true);
    });

    const amended = {
      ...issued,
      items: [{ id: "revised-item", description: "Revised design", detail: "", quantity: 1, price: 100 }],
      status: "Draft" as const,
    };
    act(() => { expect(store.updateIssued(amended)).toBe(true); });
    const saved = store.data.invoices.find(invoice => invoice.id === draft.id)!;
    expect(saved).toMatchObject({ status: "Sent", number: draft.number, issueDate: draft.issueDate, issuedAt });
    expect(saved.items[0]?.description).toBe("Revised design");
    expect(JSON.parse(saved.revisions?.[0]?.snapshot ?? "{}")).toMatchObject({ items: draft.items, status: "Sent" });

    let copy!: ReturnType<typeof store.duplicateInvoice>;
    act(() => { copy = store.duplicateInvoice(draft.id); });
    expect(copy).toMatchObject({ status: "Draft", items: amended.items, payments: [] });
    expect(copy?.id).not.toBe(draft.id);
    expect(copy?.number).not.toBe(draft.number);
  });
});
