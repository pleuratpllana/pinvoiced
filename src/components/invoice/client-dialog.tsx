import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ChoiceField, Field, NumberField } from './fields';
import { emptyClient, uid, type Client, type Currency } from '@/lib/invoice/model';
import { useStudio } from '@/lib/invoice/store';
import { toast } from 'sonner';
export function ClientDialog({ open, onOpenChange, client, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; client?: Client; onSaved?: (client: Client) => void }) {
  const { saveClient } = useStudio();
  const [draft, setDraft] = useState<Client>({ ...emptyClient, id: '' });
  useEffect(() => { if (open) setDraft(client ? { ...client } : { ...emptyClient, id: uid() }); }, [open, client]);
  const set = <K extends keyof Client>(key: K, value: Client[K]) => setDraft(d => ({ ...d, [key]: value }));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="client-dialog"><DialogHeader><DialogTitle>{client ? 'Edit client' : 'New client'}</DialogTitle><DialogDescription>Billing information</DialogDescription></DialogHeader>
    <form onSubmit={e => { e.preventDefault(); const persisted = saveClient(draft); if (!persisted) { toast.error('Client could not be saved'); return; } toast.success('Client saved'); onSaved?.(draft); onOpenChange(false); }} className="form-stack">
      <div className="form-grid"><Field label="Full name"><input required value={draft.name} onChange={e => set('name', e.target.value)} autoFocus /></Field><Field label="Company"><input value={draft.company} onChange={e => set('company', e.target.value)} /></Field></div>
      <div className="form-grid"><Field label="Website"><input type="url" value={draft.website} onChange={e => set('website', e.target.value)} placeholder="https://example.com" /></Field><Field label="Phone"><input type="tel" value={draft.phone} onChange={e => set('phone', e.target.value)} /></Field></div>
      <Field label="Email"><input type="email" value={draft.email} onChange={e => set('email', e.target.value)} /></Field>
      <Field label="Billing address"><textarea required value={draft.address} onChange={e => set('address', e.target.value)} rows={2} /></Field>
      <div className="form-grid"><Field label="Country"><input required value={draft.country} onChange={e => set('country', e.target.value)} list="countries" /><datalist id="countries">{['Kosovo','Albania','Germany','United Kingdom','United States','Switzerland','France'].map(c => <option key={c}>{c}</option>)}</datalist></Field><ChoiceField label="Client type" value={draft.type} onChange={value => set('type', value === 'Business' ? 'Business' : 'Individual')} options={[{value:'Business',label:'Business'},{value:'Individual',label:'Individual'}]} /></div>
      <Field label="Tax identification number"><input value={draft.taxId} onChange={e => set('taxId', e.target.value)} /></Field>
      <div className="form-grid"><ChoiceField label="Default currency" value={draft.currency} onChange={value => set('currency', value as Currency)} options={['EUR','USD','GBP','CHF'].map(value => ({value,label:value}))} /><NumberField label="Payment terms (days)" value={draft.paymentTerms} onChange={n => set('paymentTerms', n)} step={1} max={365} /></div>
      <Field label="Notes"><textarea value={draft.notes} onChange={e => set('notes', e.target.value)} rows={2} /></Field>
      <div className="dialog-actions"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit">Save client</Button></div>
    </form></DialogContent></Dialog>;
}
