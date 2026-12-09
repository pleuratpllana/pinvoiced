# Pinvoiced

Pinvoiced is my personal AI-powered invoicing application, created to make my invoicing workflow faster, more organized, and easier to manage. It gives me more control over invoice creation while reducing the repetitive administration around it.

## Why I built it

Preparing invoices often meant entering the same customer information, rewriting service descriptions, and assembling invoice details from scratch. I wanted a more streamlined approach where AI could help with that repeated preparation while I stayed in control of every final invoice.

Pinvoiced helps reduce manual data entry, speed up invoice preparation, and keep descriptions consistent. Reviewing and editing each proposal before it becomes an invoice keeps the process efficient without handing over the final decisions.

## How I use it

An invoice proposal can begin with a natural-language request or one of the predefined quick prompts. Pinvoiced retrieves relevant saved customer and service information from my workspace and uses OpenAI to prepare structured invoice details and professional descriptions for review.

After I approve a proposal, its customer and line items populate the invoice editor, where I can make final changes. The separate **Describe with AI** action inside the editor can generate or improve an individual line item description without preparing a full proposal.

## Features

- Create and edit invoices in a visual document studio with reusable layouts and templates.
- Manage saved customer details, invoice statuses, payments, and business settings.
- Import customer details, search records, and print invoices or save them as PDFs through the browser's print dialog.
- Prepare invoice proposals with natural-language requests or predefined quick prompts, using relevant saved workspace information.
- Review proposals before transferring the prepared details into the invoice editor.
- Generate or improve individual line item descriptions with AI inside the editor.
- Review invoice totals, payment status, outstanding amounts, and recent activity on the dashboard.
- Send invoices by email through Brevo with a PDF attachment selected in the email form.
- Sign in with email and password or Google through Supabase Auth.
- Synchronize the workspace across sessions and browser tabs with Supabase and Realtime.

## Technology

- React 19 and TypeScript for the application interface and logic.
- TanStack Start for file-based routing, server rendering, and server API routes, with Vite as the build tool.
- Nitro's Vercel preset for deployment on Vercel.
- Supabase Auth, PostgreSQL, Row Level Security, and Realtime for authentication and workspace persistence.
- OpenAI's Responses API for invoice proposal and line item writing assistance.
- Brevo transactional email for invoice delivery.
- Tailwind CSS and Radix UI primitives for the interface.

## Architecture

Pinvoiced uses TanStack Start. Page routes live in `src/routes/`; server endpoints handle AI assistance and invoice email delivery. Shared invoice behavior and persistence live under `src/lib/invoice/`.

The signed-in user's workspace is stored in the `public.studio_state` table, with Row Level Security scoping each row to its owner. The browser uses the Supabase publishable key and the user's session. Server endpoints validate the session and owner authorization before reading workspace data or calling external services. OpenAI and Brevo credentials stay in server-only environment variables. Supabase Realtime sends data-free change notifications so other sessions can refresh the workspace.

Vercel runs the application through the Nitro Vercel preset, and the connected GitHub integration handles production deployments.

## Local development

Local development requires Node.js 24 or later and npm. Install dependencies, configure local environment variables, then start the development server:

```sh
npm install
npm run dev
```

## Environment variables

The browser build requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Server runtime configuration requires `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `INVOICE_OWNER_USER_ID`, `OPENAI_API_KEY`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME`. Production values belong in Vercel's environment settings; server credentials must stay out of `VITE_*` variables.

## Verification

Run the available project checks with:

```sh
npm test
npm run build
npm run lint
```
