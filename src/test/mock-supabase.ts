import { beforeEach, vi } from "vitest";

const state = new Map<string, { data: unknown; revision: number }>();
const listeners = new Set<(event: string, session: { user: { id: string } } | null) => void>();
let currentUserId = "test-user";
let queryUserId = currentUserId;
const query = {
  select() { return query; },
  eq(_column: string, userId: string) { queryUserId = userId; return query; },
  async maybeSingle() {
    const remote = state.get(queryUserId);
    return { data: remote ? { revision: remote.revision, data: remote.data } : null, error: null };
  },
};

export const supabase = {
  auth: {
    onAuthStateChange(callback: (event: string, session: { user: { id: string } } | null) => void) {
      listeners.add(callback);
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
    },
    async getSession() {
      return { data: { session: currentUserId ? { user: { id: currentUserId } } : null } };
    },
    async signOut() {
      currentUserId = "";
      for (const listener of listeners) listener("SIGNED_OUT", null);
      return { error: null };
    },
  },
  from: vi.fn(() => query),
  rpc: vi.fn(async (_name: string, args: { _data: unknown }) => {
    const current = state.get(currentUserId) ?? { data: null, revision: 0 };
    const next = { data: args._data, revision: current.revision + 1 };
    state.set(currentUserId, next);
    return { data: { saved: true, revision: next.revision, data: next.data }, error: null };
  }),
  channel: vi.fn(() => ({ on() { return this; }, subscribe() { return this; } })),
  removeChannel: vi.fn(async () => undefined),
  setUser(userId: string | null) {
    currentUserId = userId ?? "";
    for (const listener of listeners) listener(userId ? "SIGNED_IN" : "SIGNED_OUT", userId ? { user: { id: userId } } : null);
  },
};

beforeEach(() => {
  state.clear();
  currentUserId = "test-user";
  queryUserId = currentUserId;
  listeners.clear();
});
