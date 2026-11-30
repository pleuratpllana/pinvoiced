import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { emptyClient } from "@/lib/invoice/model";

describe("invoice issuing", () => {
  it("persists a finalized invoice and rejects a duplicate invoice number", async () => {
    window.localStorage.clear();
    let store!: ReturnType<typeof useStudio>;
    function CaptureStore() {
      store = useStudio();
      return null;
    }
    render(<StudioProvider><CaptureStore /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    let first!: ReturnType<typeof store.newInvoice>;
    act(() => { first = store.newInvoice(); });
    const prepare = (draft: typeof first, number: string) => ({
      ...draft,
      number,
      business: { ...draft.business, name: "Studio", address: "Pristina", email: "studio@example.test", vatRegistered: false },
      client: { ...emptyClient, id: `client-${draft.id}`, name: "Client", address: "Pristina" },
      items: [{ id: `item-${draft.id}`, description: "Design", detail: "", quantity: 1, price: 100 }],
      treatment: "unregistered" as const,
    });
    const firstReady = prepare(first, first.number);
    const secondReady = { ...firstReady, id: `${first.id}-duplicate`, number: `${first.number}-OTHER`, createdAt: new Date().toISOString() };
    act(() => { expect(store.saveInvoice(firstReady)).toBe(true); });
    act(() => { expect(store.saveInvoice(secondReady)).toBe(true); });
    expect(store.data.invoices.map(invoice => [invoice.id, invoice.status])).toContainEqual([first.id, "Draft"]);

    act(() => { expect(store.issueInvoice(firstReady)).toBe(true); });
    expect(store.data.invoices.find(invoice => invoice.id === first.id)).toMatchObject({ status: "Sent", number: first.number });
    const issued = store.data.invoices.find(invoice => invoice.id === first.id)!;
    const amended = { ...issued, items: issued.items.map(item => ({ ...item, description: "Revised design" })), status: "Draft" as const };
    act(() => { expect(store.updateIssued(amended)).toBe(true); });
    const savedAmendment = store.data.invoices.find(invoice => invoice.id === first.id)!;
    expect(savedAmendment).toMatchObject({ status: "Sent", number: issued.number, issueDate: issued.issueDate });
    expect(savedAmendment.items[0]?.description).toBe("Revised design");
    expect(JSON.parse(savedAmendment.revisions?.[0]?.snapshot ?? "{}")).toMatchObject({ items: issued.items, status: "Sent" });
    const duplicateReady = { ...secondReady, number: first.number };
    act(() => { expect(store.saveInvoice(duplicateReady)).toBe(true); });
    expect(() => store.issueInvoice(duplicateReady)).toThrow("already in use");
    expect(store.data.invoices.find(invoice => invoice.id === secondReady.id)?.status).toBe("Draft");

    let copy!: ReturnType<typeof store.duplicateInvoice>;
    act(() => { copy = store.duplicateInvoice(first.id); });
    expect(copy).toMatchObject({ status: "Draft", client: firstReady.client, items: amended.items, payments: [] });
    expect(copy?.id).not.toBe(first.id);
    expect(copy?.number).not.toBe(first.number);
  });
});
