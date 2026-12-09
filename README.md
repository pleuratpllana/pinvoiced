# Pinvoiced

Pinvoiced is a personal invoicing application I built for myself. It brings invoice drafting, editing, delivery, and record keeping into one private workspace.

## Features

- Create and edit invoices in a visual document studio, with reusable layouts and templates.
- Manage saved clients, invoice statuses, payments, and business settings.
- Import client details, search records, and export invoices as printable documents.
- Draft invoice content and line item descriptions with AI using saved workspace details.
- Send invoices by email through Brevo.
- Sign in with email and password or Google through Supabase Auth.
- Keep the workspace synchronized across sessions and browser tabs with Supabase and Realtime.

## Technology

- React 19, TypeScript, Vite, and TanStack Start with file-based routing.
- Nitro's Vercel preset for server rendering and server API routes.
- Supabase Auth, PostgreSQL, Row Level Security, and Realtime.
- OpenAI Responses API for optional invoice writing assistance.
- Brevo transactional email for invoice delivery.
- Tailwind CSS and Radix UI primitives for the interface.

## Architecture

The app is a TanStack Start application. Page routes live in `src/routes/`; the two server endpoints handle AI assistance and invoice email delivery. Shared invoice behavior and persistence live under `src/lib/invoice/`.

Supabase stores the signed-in user's workspace in the `public.studio_state` table. Row Level Security scopes each row to its owner. The browser uses the Supabase publishable key and a user session; server endpoints validate the session and owner authorization before reading workspace data or calling external services. OpenAI and Brevo credentials are server-only environment variables. Supabase Realtime broadcasts data-free change notifications so other sessions can refresh the workspace.

Vercel builds and runs the application through the Nitro Vercel preset. Production deployment is handled by the connected GitHub integration.

## Local development

Requirements: Node.js 24 or later and npm.

1. Clone the repository and install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in local development values. Keep private credentials out of browser variables and out of Git.
3. Start the development server:

   ```sh
   npm run dev
   ```

## Environment variables

The browser build requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Server runtime configuration requires `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `INVOICE_OWNER_USER_ID`, `OPENAI_API_KEY`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME`. Configure production values in Vercel's environment settings. Never put server secrets in `VITE_*` variables.

## Verification

```sh
npm test
npm run build
npm run lint
```
