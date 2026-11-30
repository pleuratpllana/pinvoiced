import { createFileRoute } from '@tanstack/react-router';
import { Workspace } from '@/components/invoice/workspace';
export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'Workspace — Personal Invoice Studio' }, { name: 'description', content: 'Your private freelance invoicing workspace. Create beautiful invoices, manage clients, and track payments.' }, { property: 'og:title', content: 'Workspace — Personal Invoice Studio' }, { property: 'og:description', content: 'Good work. Beautifully invoiced. A personal invoice studio for independent work.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: Workspace,
});
