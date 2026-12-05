# EventsHub Nigeria

EventsHub is a Nigerian ticketing marketplace for concerts, comedy shows, conferences, nightlife, campus events, and private organizer-led events. It runs as a standalone TanStack Start app with Supabase for auth/database and Vercel for hosting.

## Local Setup

1. Install Node.js 22.12 or newer.
2. Install dependencies:

```bash
npm install
```

3. Create `.env.local`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxx
PAYSTACK_SECRET_KEY=sk_test_xxx
```

4. Apply Supabase migrations from `supabase/migrations`.
5. Run locally:

```bash
npm run dev
```

## Supabase Auth

Email/password works through Supabase Auth. To enable Google sign-up:

1. In Google Cloud Console, create an OAuth client for the deployed domain.
2. In Supabase, open `Authentication > Providers > Google`.
3. Paste the Google client ID and secret.
4. Add these redirect URLs in Supabase:

```text
http://localhost:8080
https://your-domain.com
```

Supabase remains the database and auth system. If you later want a dedicated auth product, Clerk is the easiest Vercel-native alternative, but Supabase is enough for this marketplace.

## Deploy To Vercel

1. Push this repository to GitHub.
2. Import it in Vercel.
3. Set framework to `Vite` if Vercel does not detect it.
4. Use these build settings:

```text
Install command: npm install
Build command: npm run build
Output: managed by Nitro/Vercel preset
Node.js: 22.x
```

5. Add the same Supabase environment variables in Vercel Project Settings.
6. Deploy a preview, test auth, event creation, checkout, and QR tickets.
7. Promote the preview to production when it passes.

CLI option:

```bash
npm i -g vercel
vercel
vercel --prod
```

## Paystack Ticket Payments

Checkout initializes each payment on the server with the Paystack secret key, then opens Paystack InlineJS using the returned access code. Orders and line items are stored as pending before checkout. Tickets are issued only after the server verifies the transaction amount, currency, reference, and status. A signed `charge.success` webhook repeats verification and safely handles duplicate deliveries.

The Paystack secret key must stay server-side; do not prefix it with `VITE_`. InlineJS resumes the server-created access code, so a public key is not needed in the browser for this flow.

Set `PAYSTACK_SECRET_KEY` in Vercel for server-side transaction initialization and verification, and also set it as a Supabase Edge Function secret for webhook verification. Set the email values only as Supabase Edge Function secrets:

- `PAYSTACK_SECRET_KEY` — use a test key while validating, then a live key for production.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL` — used to email buyers their confirmed ticket details and full ticket images with QR codes, organizers new sale and buyer details, and buyers verified failed/abandoned payment notices.

Deploy the database migrations and both Edge Functions:

```bash
npx supabase db push --remote
npx supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxx RESEND_API_KEY=re_xxx RESEND_FROM_EMAIL="EventsHub <tickets@your-verified-domain.com>"
npx supabase functions deploy paystack-webhook
npx supabase functions deploy paystack-payment-status
npx supabase functions deploy resend-unsent-ticket-emails
```

In the Paystack dashboard, configure the webhook URL as:

```text
https://your-project-ref.supabase.co/functions/v1/paystack-webhook
```

Test with Paystack test keys and verify that a successful test payment creates one paid order, one set of tickets, and one confirmation email before switching to live keys.
The checkout sends a payment-status request after a successful payment as well as when the buyer closes or encounters an error in the Paystack window. The status function verifies the reference with Paystack, fulfills a verified successful payment if needed, and emails each ticket as a full SVG image attachment containing its QR code, buyer, ticket type, event, date, and venue, along with a link to My Tickets. It also emails the event organizer's contact address with the buyer's name, email, phone, ticket type, and ticket serial, with the ticket images attached. Resend idempotency keys and order markers prevent duplicate notifications across the webhook and checkout paths. Terminal `failed` or `abandoned` results receive a separate status email; pending transactions are not reported as failures. If the browser closes before it can send a status request, successful ticket delivery still depends on the Paystack webhook being configured and reachable.

Ticket QR codes contain only the unique ticket serial. Scanning the code while signed in as the event organizer opens that event's check-in page; after check-in, it displays the buyer name, ticket type, and ticket ID. Admins can use **Resend unsent ticket emails** on the Admin Organizers page to send confirmation emails for paid orders with issued tickets that are not marked as emailed.

## Event lifecycle

Organizers can delete events that have no order, ticket, or refund history. A delete request for an event with history keeps it as a draft instead, preserving attendee and payment records. A scheduled database job runs daily at 01:15 Nigeria time and moves past published or ended events to draft, using `ends_at` when available and otherwise the event start date. Events whose end date has passed cannot be published again.

Event artwork is uploaded through the authenticated `/api/event-artwork` endpoint to the public Supabase Storage `event-artwork` bucket. Apply the storage migration before using the upload form; only users with the organizer role can upload into their own storage folder. The service worker uses a build-versioned cache for icons only, fetches navigations and JavaScript from the network, and is configured to update without requiring users to clear their browser cache.

## Merchant Payouts

Organizers now have a payout profile in the dashboard. Before publishing an event, they must add:

- Business name
- Contact email and phone
- Bank name
- Account name
- 10 digit Nigerian account number
- Paystack transfer recipient code, Flutterwave beneficiary reference, or manual settlement mode

Buyer checkout is collected by Paystack. Organizer payout settings remain separate and describe where the organizer receives settlement:

- Paystack transfers
- Flutterwave transfers
- Manual bank settlement

## Profit Model

Start simple:

- Charge 5% to 10% per paid ticket as the platform fee.
- Offer paid event promotion for featured placement.
- Add organizer subscriptions for analytics, reserved seating, custom branding, and faster payouts.
- Add attendee convenience fees only if pricing stays transparent.
- Keep free events free or charge organizers for premium tools only.

For Nigeria, the best wedge is trust: verified organizers, instant QR tickets, bank-transfer-friendly checkout, WhatsApp sharing, fast refunds, and reliable door scanning.
