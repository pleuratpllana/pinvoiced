import { createElement, useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInvoice, initialData, type Status, type StudioData } from "@/lib/invoice/model";
import { StudioProvider, useStudio } from "@/lib/invoice/store";

const cloud = vi.hoisted(() => {
  const state: { data: StudioData | null; revision: number } = { data: null, revision: 0 };
  const query = {
    select() { return query; },
    eq() { return query; },
    async maybeSingle() {
      return { data: state.data ? { revision: state.revision, data: state.data } : null, error: null };
    },
  };
  return {
    state,
    rpc: vi.fn(async (_name: string, args: { _data: unknown }) => {
      state.data = args._data as StudioData;
      state.revision += 1;
      return { data: { saved: true, revision: state.revision, data: state.data }, error: null };
    }),
    from: vi.fn(() => query),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
      getSession: async () => ({ data: { session: { user: { id: "storage-test-user" } } } }),
      signOut: vi.fn(),
    },
    from: cloud.from,
    rpc: cloud.rpc,
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: async () => undefined,
  },
}));

let changeStatus: (id: string, status: Status) => Promise<boolean>;
function StoreProbe() {
  const store = useStudio();
  useEffect(() => {
    changeStatus = store.updateInvoiceStatus;
  }, [store.updateInvoiceStatus]);
  return <span data-testid="cloud-status">{store.cloudStatus}</span>;
}

describe("invoice status saves when browser storage is full", () => {
  beforeEach(() => {
    window.localStorage.clear();
    cloud.state.data = null;
    cloud.state.revision = 0;
    cloud.rpc.mockClear();
    cloud.from.mockClear();
  });

  it("saves repeated status changes to cloud without writing revision snapshots", async () => {
    const data = initialData();
    const invoice = createInvoice(data);
    Object.assign(invoice, { id: "invoice-cloud-status", status: "Sent", statusOverride: "Unpaid" });
    data.invoices = [invoice];
    window.localStorage.setItem("personal-invoice-studio.v1.storage-test-user", JSON.stringify(data));

    render(<StudioProvider><StoreProbe /></StudioProvider>);
    await waitFor(() => expect(screen.getByTestId("cloud-status")).toHaveTextContent("synced"));

    const originalSetItem = Storage.prototype.setItem;
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key === "personal-invoice-studio.v1.storage-test-user") {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return originalSetItem.call(this, key, value);
    });

    const statuses: Status[] = ["Paid", "Unpaid", "Partially Paid", "Paid", "Unpaid", "Paid", "Overdue", "Paid"];
    for (const status of statuses) {
      await expect(changeStatus(invoice.id, status)).resolves.toBe(true);
    }

    const cloudInvoice = cloud.state.data!.invoices[0]!;
    expect(cloudInvoice.statusOverride).toBe("Paid");
    expect(cloudInvoice.revisions ?? []).toHaveLength(0);
    expect(cloud.rpc).toHaveBeenCalledTimes(statuses.length + 1);
    setItemSpy.mockRestore();
  });
});
