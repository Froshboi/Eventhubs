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

## Merchant Payouts

Organizers now have a payout profile in the dashboard. Before publishing an event, they must add:

- Business name
- Contact email and phone
- Bank name
- Account name
- 10 digit Nigerian account number
- Paystack transfer recipient code, Flutterwave beneficiary reference, or manual settlement mode

Recommended live money flow:

1. Buyer pays through Paystack or Flutterwave checkout.
2. Payment webhook verifies the transaction server-side.
3. The order changes from pending to paid.
4. Tickets are generated only after webhook confirmation.
5. Platform fee is deducted.
6. Organizer payout is sent through provider transfers or settled manually.

Do not use the current test checkout for live money. It issues tickets immediately so the buying flow can be tested before payment webhooks are connected.

## Profit Model

Start simple:

- Charge 5% to 10% per paid ticket as the platform fee.
- Offer paid event promotion for featured placement.
- Add organizer subscriptions for analytics, reserved seating, custom branding, and faster payouts.
- Add attendee convenience fees only if pricing stays transparent.
- Keep free events free or charge organizers for premium tools only.

For Nigeria, the best wedge is trust: verified organizers, instant QR tickets, bank-transfer-friendly checkout, WhatsApp sharing, fast refunds, and reliable door scanning.
