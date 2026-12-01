import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { validBackup, type StudioData } from './model';

/** Cloud copy never carries the per-tab sync counter. */
export function cloudPayload(data: StudioData): Omit<StudioData, 'syncVersion'> {
  const { syncVersion: _sync, ...rest } = data;
  return rest;
}
export const sameCloudData = (a: StudioData, b: StudioData) =>
  JSON.stringify(cloudPayload(a)) === JSON.stringify(cloudPayload(b));

export interface RemoteState { revision: number; data: StudioData | null }

export async function fetchRemoteState(userId: string): Promise<RemoteState> {
  const { data, error } = await supabase.from('studio_state').select('revision, data').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return { revision: 0, data: null };
  return { revision: Number(data.revision), data: validBackup(data.data) ? data.data : null };
}

/** Compare-and-swap save: fails (saved=false) with the newer remote copy when someone saved first. */
export async function saveRemoteState(expected: number, next: StudioData): Promise<{ saved: boolean } & RemoteState> {
  const { data, error } = await supabase.rpc('save_studio_state', { _expected: expected, _data: cloudPayload(next) as unknown as Json });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    saved: !!row?.saved,
    revision: Number(row?.revision ?? 0),
    data: row && validBackup(row.data) ? row.data : null,
  };
}

const baseKey = (userId: string) => `personal-invoice-studio.cloud-base.${userId}`;
/** Last copy this browser confirmed with the cloud; the base for three-way merges. */
export function readSyncedBase(userId: string): RemoteState | null {
  try {
    const raw = localStorage.getItem(baseKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { revision: number; data: unknown };
    return validBackup(parsed.data) ? { revision: parsed.revision, data: parsed.data } : null;
  } catch { return null; }
}
export function writeSyncedBase(userId: string, state: RemoteState) {
  try { localStorage.setItem(baseKey(userId), JSON.stringify(state)); } catch { /* cache only */ }
}
export function clearSyncedBase(userId: string) {
  try { localStorage.removeItem(baseKey(userId)); } catch { /* ignore */ }
}
