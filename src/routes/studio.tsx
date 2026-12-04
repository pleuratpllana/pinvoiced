import { createFileRoute } from '@tanstack/react-router';
import { InvoiceStudio } from '@/components/invoice/studio';
export const Route = createFileRoute('/studio')({
  validateSearch: (search: Record<string, unknown>): { invoice?: string } => typeof search['invoice'] === 'string' ? { invoice: search['invoice'] } : {},
  head: () => ({ meta: [{ title: 'Invoice Studio — Pinvoicely' }, { name: 'description', content: 'Design, edit, and print your personal invoices on an interactive A4 canvas.' }, { property: 'og:title', content: 'Invoice Studio — Pinvoicely' }, { property: 'og:description', content: 'Your private, editorial invoice design workspace.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: StudioPage,
});
function StudioPage() { const { invoice } = Route.useSearch(); return <InvoiceStudio invoiceId={invoice} />; }
