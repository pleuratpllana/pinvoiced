# Pinvoiced

Pinvoiced is my personal AI-powered invoicing application. I built it to make the invoicing work in my own workflow faster, more organized, and easier to manage while keeping me in control of every invoice I send.

## Why I built it

I found that traditional invoicing involved a lot of repeated work: entering the same customer details, rewriting service descriptions, and preparing invoice details from scratch. I wanted a tool that could take care of more of that repetitive preparation without taking the final decisions away from me.

I built Pinvoiced around that idea. I can use the information I have already saved, ask AI to help prepare a proposal, and review the result before I create an invoice. That gives me more control over the process, reduces manual data entry, and leaves me more time for the work behind the invoice.

## How I use it

I can enter a natural-language request or choose one of the predefined quick prompts to start an invoice proposal. Pinvoiced retrieves relevant saved customer and service information from my workspace and sends that context to OpenAI to prepare structured invoice details and professional descriptions.

I review the proposal before approving it. When I approve it, Pinvoiced transfers the proposed customer and line items into the invoice editor so I can check and adjust the invoice before saving or sending it. Inside the editor, I can also use **Describe with AI** to generate or improve the description for an individual line item.

## What I can do

- I create and edit invoices in the invoice studio, then track them in my invoice history.
- I manage saved customer records and reuse their details when preparing invoices.
- I use natural-language requests or predefined AI prompts to prepare invoice proposals from relevant saved information.
- I review proposals and transfer the approved details into the correct invoice fields.
- I generate or improve individual line-item descriptions from inside the editor.
- I use the dashboard to review invoice totals, payment status, outstanding amounts, and recent activity.
- I print an invoice or save it as a PDF through the browser's print dialog.
- I send an invoice by email through Brevo with a PDF attachment that I select in the email form.
- I sign in with email and password or Google, and I keep my workspace synchronized across sessions and browser tabs.

## Technology I use

- I build the interface with React 19 and TypeScript.
- I use TanStack Start for file-based routing, server rendering, and server routes, with Vite as the build tool.
- I use Nitro's Vercel preset to run the application on Vercel.
- I use Supabase Auth, PostgreSQL, Row Level Security, and Realtime for authentication and workspace persistence.
- I use OpenAI's Responses API for invoice proposal and line-item writing assistance.
- I use Brevo's transactional email API to deliver invoices.
- I use Tailwind CSS and Radix UI primitives for the interface.

## Project architecture

I organize page and API routes in `src/routes/` and shared invoice behavior in `src/lib/invoice/`. My AI assistance and invoice email server endpoints keep calls to OpenAI and Brevo on the server.

I store each signed-in user's workspace in the `public.studio_state` table. Row Level Security scopes workspace data to its owner, and Supabase Realtime lets other signed-in sessions know when the workspace changes. The browser uses the Supabase publishable key and the signed-in user's session. Server routes validate the session and owner authorization before accessing private workspace data or calling external services.

I keep OpenAI and Brevo credentials in server-only runtime environment variables. I deploy through Vercel using the Nitro Vercel preset, with the connected GitHub integration handling production deployments.

## Local development

I use Node.js 24 or later and npm.

```sh
npm install
npm run dev
```

I configure the required browser and server environment variables in my local development environment. I keep private credentials out of browser variables and out of Git; production values belong in Vercel's environment settings.

## Verification

I can run the available project checks with:

```sh
npm test
npm run build
npm run lint
```
