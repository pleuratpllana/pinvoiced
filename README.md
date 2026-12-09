# Pinvoiced

Pinvoiced is my personal AI-powered invoicing application. I built it for myself to improve and simplify the way I manage invoicing: I wanted more control over invoice creation, less repetitive administration, and a faster, more organized workflow.

## Why I built it

I was spending too much time entering the same customer information, rewriting service descriptions, and preparing invoice details from scratch. I wanted a more intelligent way to handle that repeated work, with AI helping me prepare the details while I stayed in control of the final invoice.

With Pinvoiced, I can spend less time on manual data entry, prepare invoices faster, and keep descriptions more consistent. I can review and edit everything before I save or send an invoice, leaving me more time for the work behind the paperwork.

## How I use it

I start an invoice proposal by entering a natural-language prompt or choosing one of my predefined quick prompts. Pinvoiced retrieves relevant saved customer and service information from my workspace, then uses OpenAI to prepare structured invoice details and professional descriptions for me to review.

When I approve a proposal, Pinvoiced transfers its customer and line items into the invoice editor and populates the relevant fields. I can make any final edits there. For a single line item, I can also use **Describe with AI** inside the editor to generate or improve its description without creating a full proposal.

## Features

- I create and edit invoices in a visual document studio, with reusable layouts and templates.
- I manage saved customer details, invoice statuses, payments, and business settings.
- I import customer details, search records, and print invoices or save them as PDFs through the browser's print dialog.
- I prepare invoice proposals with natural-language prompts or predefined quick prompts, using relevant saved workspace information.
- I review proposals before transferring the generated details into the invoice editor.
- I generate or improve individual line item descriptions with AI from inside the editor.
- I review invoice totals, payment status, outstanding amounts, and recent activity on the dashboard.
- I send invoices by email through Brevo, with a PDF attachment that I select in the email form.
- I sign in with email and password or Google through Supabase Auth.
- I keep my workspace synchronized across sessions and browser tabs with Supabase and Realtime.

## Technology

- I build the application with React 19, TypeScript, Vite, and TanStack Start with file-based routing.
- I use Nitro's Vercel preset for server rendering and server API routes.
- I use Supabase Auth, PostgreSQL, Row Level Security, and Realtime.
- I use OpenAI's Responses API for invoice proposal and line item writing assistance.
- I use Brevo transactional email for invoice delivery.
- I use Tailwind CSS and Radix UI primitives for the interface.

## Architecture

I build Pinvoiced as a TanStack Start application. Page routes live in `src/routes/`; server endpoints handle AI assistance and invoice email delivery. Shared invoice behavior and persistence live under `src/lib/invoice/`.

I store the signed-in user's workspace in the `public.studio_state` table. Row Level Security scopes each row to its owner. The browser uses the Supabase publishable key and the user's session; server endpoints validate the session and owner authorization before reading workspace data or calling external services. I keep OpenAI and Brevo credentials in server-only environment variables. Supabase Realtime sends data-free change notifications so other sessions can refresh the workspace.

I build and run the application on Vercel through the Nitro Vercel preset. The connected GitHub integration handles production deployments.

## Local development

I use Node.js 24 or later and npm. I clone the repository, install dependencies, configure local environment variables, and start the development server:

```sh
npm install
npm run dev
```

## Environment variables

I configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the browser build. For server runtime, I configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `INVOICE_OWNER_USER_ID`, `OPENAI_API_KEY`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME`. I set production values in Vercel's environment settings and keep server credentials out of `VITE_*` variables.

## Verification

I run the available project checks with:

```sh
npm test
npm run build
npm run lint
```
