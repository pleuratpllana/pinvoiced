import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InvoiceStudio } from "@/components/invoice/studio";
import { createInvoice, emptyClient, initialData, mergeConcurrentState } from "@/lib/invoice/model";
import { StudioProvider, useStudio } from "@/lib/invoice/store";
import { supabase } from "@/integrations/supabase/client";

vi.mock("@/integrations/supabase/client", async () => import("./mock-supabase"));

const peers = new Map<string, Set<FakeBroadcastChannel>>();
class FakeBroadcastChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  closed = false;
  constructor(readonly name: string) {
    const group = peers.get(name) ?? new Set<FakeBroadcastChannel>();
    group.add(this);
    peers.set(name, group);
  }
  postMessage(data: unknown) {
    for (const peer of peers.get(this.name) ?? []) {
      if (peer !== this && !peer.closed) {
        queueMicrotask(() => peer.onmessage?.({ data: structuredClone(data) } as MessageEvent));
      }
    }
  }
  close() {
    this.closed = true;
    peers.get(this.name)?.delete(this);
  }
}

let stores: ReturnType<typeof useStudio>[] = [];
function CapturedStudio({ invoiceId, index }: { invoiceId: string; index: number }) {
  stores[index] = useStudio();
  return <InvoiceStudio invoiceId={invoiceId} />;
}
function LiveStudio({ invoiceId }: { invoiceId: string }) {
  return <>
    <StudioProvider><CapturedStudio invoiceId={invoiceId} index={0} /></StudioProvider>
    <StudioProvider><CapturedStudio invoiceId={invoiceId} index={1} /></StudioProvider>
  </>;
}

describe("cross-tab invoice synchronization", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    peers.clear();
    stores = [];
  });

  beforeEach(() => {
    window.localStorage.clear();
    peers.clear();
    stores = [];
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
  });

  it("merges changes to different fields while preserving deletions", () => {
    const base = {
      client: { id: "c1", name: "Original", address: "Pristina" },
      items: [{ id: "i1", description: "Design", price: 100 }],
    };
    const local = { ...base, client: { ...base.client, name: "Local edit" } };
    const remote = { ...base, items: [{ ...base.items[0]!, price: 125 }] };
    expect(mergeConcurrentState(base, local, remote)).toEqual({
      client: { id: "c1", name: "Local edit", address: "Pristina" },
      items: [{ id: "i1", description: "Design", price: 125 }],
    });
  });

  it("uses storage events as a fallback and ignores stale snapshots", async () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    let store!: ReturnType<typeof useStudio>;
    function Capture() { store = useStudio(); return null; }
    render(<StudioProvider><Capture /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));

    const fresh = { ...initialData(), syncVersion: { counter: 4, writer: "other-tab" }, business: { ...initialData().business, name: "Latest business" } };
    const freshJson = JSON.stringify(fresh);
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", freshJson);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: "personal-invoice-studio.v1.test-user", newValue: freshJson })));
    await waitFor(() => expect(store.data.business.name).toBe("Latest business"));

    const stale = { ...initialData(), syncVersion: { counter: 3, writer: "old-tab" }, business: { ...initialData().business, name: "Stale business" } };
    const staleJson = JSON.stringify(stale);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: "personal-invoice-studio.v1.test-user", newValue: staleJson })));
    expect(store.data.business.name).toBe("Latest business");
  });

  it("updates an open editor in both directions and synchronizes invoice deletion", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    invoice.business.name = "Studio";
    invoice.client = { ...emptyClient, id: "client-1", name: "Client", address: "Pristina" };
    invoice.items = [{ id: "item-1", description: "Design", detail: "", quantity: 1, price: 100 }];
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(data));
    const view = render(<LiveStudio invoiceId={invoice.id} />);

    await waitFor(() => expect(screen.getAllByLabelText("Invoice name")).toHaveLength(2));
    const names = screen.getAllByLabelText("Invoice name");
    fireEvent.change(names[0]!, { target: { value: "Edited in editor tab" } });
    await waitFor(() => expect(screen.getAllByLabelText("Invoice name")[1]).toHaveValue("Edited in editor tab"), { timeout: 4000 });

    fireEvent.change(screen.getAllByLabelText("Invoice notes")[1]!, { target: { value: "Unsaved note from second tab" } });
    const latest = stores[0]!.data.invoices.find(item => item.id === invoice.id)!;
    act(() => { expect(stores[0]!.saveInvoice({ ...latest, name: "Concurrent title update" })).toBe(true); });
    await waitFor(() => expect(screen.getAllByLabelText("Invoice name")[1]).toHaveValue("Concurrent title update"));
    await waitFor(() => expect(stores[0]!.data.invoices.find(item => item.id === invoice.id)).toMatchObject({
      name: "Concurrent title update",
      notes: "Unsaved note from second tab",
    }), { timeout: 4000 });

    fireEvent.change(screen.getAllByLabelText("Invoice name")[1]!, { target: { value: "Edited in preview tab" } });
    await waitFor(() => expect(screen.getAllByLabelText("Invoice name")[0]).toHaveValue("Edited in preview tab"), { timeout: 4000 });

    const client = { ...emptyClient, id: "client-2", name: "New client" };
    act(() => { expect(stores[0]!.saveClient(client)).toBe(true); });
    await waitFor(() => expect(stores[1]!.data.clients).toContainEqual(client));
    let created!: NonNullable<ReturnType<typeof stores[number]["newInvoice"]>>;
    act(() => {
      const result = stores[0]!.newInvoice();
      if (!result) throw new Error("Invoice should be saved before it is returned.");
      created = result;
    });
    await waitFor(() => expect(stores[1]!.data.invoices.some(item => item.id === created.id)).toBe(true));
    act(() => { expect(stores[1]!.deleteInvoice(created.id)).toBe(true); });
    await waitFor(() => expect(stores[0]!.data.invoices.some(item => item.id === created.id)).toBe(false));
    act(() => { expect(stores[0]!.deleteInvoice(invoice.id)).toBe(true); });
    await waitFor(() => expect(stores[1]!.data.invoices.some(item => item.id === invoice.id)).toBe(false));
    await waitFor(() => expect(screen.queryAllByLabelText("Invoice name")).toHaveLength(0));
    view.unmount();
  }, 15_000);

  it("keeps legacy records untouched and switches only to the active account's local workspace", async () => {
    const legacy = { ...initialData(), clients: [{ ...emptyClient, id: "legacy-client", name: "Unassigned legacy record" }] };
    const ownerAccount = { ...initialData(), clients: [{ ...emptyClient, id: "owner-client", name: "Owner account" }] };
    const otherAccount = { ...initialData(), clients: [{ ...emptyClient, id: "other-client", name: "Other account" }] };
    const legacyJson = JSON.stringify(legacy);
    window.localStorage.setItem("personal-invoice-studio.v1", legacyJson);
    window.localStorage.setItem("personal-invoice-studio.v1.test-user", JSON.stringify(ownerAccount));
    window.localStorage.setItem("personal-invoice-studio.v1.other-user", JSON.stringify(otherAccount));

    let store!: ReturnType<typeof useStudio>;
    function Capture() { store = useStudio(); return null; }
    render(<StudioProvider><Capture /></StudioProvider>);
    await waitFor(() => expect(store.ready).toBe(true));
    await waitFor(() => expect(peers.has("personal-invoice-studio.sync.v1.test-user")).toBe(true));
    await waitFor(() => expect(store.data.clients[0]?.name).toBe("Owner account"));
    expect(window.localStorage.getItem("personal-invoice-studio.v1")).toBe(legacyJson);

    act(() => {
      (supabase as unknown as { setUser: (userId: string | null) => void }).setUser("other-user");
    });
    await waitFor(() => expect(store.user?.id).toBe("other-user"));
    await waitFor(() => expect(store.data.clients[0]?.name).toBe("Other account"));
    expect(peers.has("personal-invoice-studio.sync.v1.other-user")).toBe(true);
    expect(store.data.clients.some(client => client.id === "owner-client")).toBe(false);
    expect(store.data.clients.some(client => client.id === "legacy-client")).toBe(false);

    act(() => {
      (supabase as unknown as { setUser: (userId: string | null) => void }).setUser(null);
    });
    expect(store.data.clients).toEqual([]);

    act(() => {
      (supabase as unknown as { setUser: (userId: string | null) => void }).setUser("test-user");
    });
    await waitFor(() => expect(store.user?.id).toBe("test-user"));
    await waitFor(() => expect(store.data.clients[0]?.name).toBe("Owner account"));
    expect(store.data.clients.some(client => client.id === "other-client")).toBe(false);
    expect(window.localStorage.getItem("personal-invoice-studio.v1")).toBe(legacyJson);
  });
});
