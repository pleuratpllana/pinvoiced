import { describe, expect, it } from 'vitest';
import { initialData, mergeConcurrentState, type StudioData, type Client } from '@/lib/invoice/model';

const client = (id: string, name: string) => ({ id, name } as unknown as Client);
const withClients = (clients: Client[]): StudioData => ({ ...initialData(), clients });

describe('cloud migration merge', () => {
  it('keeps both existing local records and cloud records on first sync', () => {
    const merged = mergeConcurrentState(initialData(), withClients([client('local', 'Local')]), withClients([client('cloud', 'Cloud')]));
    expect(merged.clients.map(c => c.id).sort()).toEqual(['cloud', 'local']);
  });
  it('does not resurrect a record deleted elsewhere when this browser had no edits', () => {
    const base = withClients([client('a', 'A'), client('b', 'B')]);
    const merged = mergeConcurrentState(base, base, withClients([client('a', 'A')]));
    expect(merged.clients.map(c => c.id)).toEqual(['a']);
  });
  it('keeps a newer cloud edit when the stale local copy did not change that record', () => {
    const base = withClients([client('a', 'Old')]);
    const merged = mergeConcurrentState(base, base, withClients([client('a', 'New')]));
    expect(merged.clients[0]?.name).toBe('New');
  });
});
