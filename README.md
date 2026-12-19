# Golden Capital

A responsive investment-platform prototype with a public marketing site, client dashboard, admin workspace, and a clearly separated demo mode.

## Run locally

```sh
npm install
npm run dev
```

Without a Supabase project configured, the app runs in **demo mode**. Demo sessions are in-memory only; the sample balance and activity are illustrative and are not real transactions.

## Connect Supabase

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to that project's URL and public anon key. Never put a service-role key in browser code.
3. Apply `supabase/migrations/20261219000000_initial_schema.sql` in the Supabase SQL editor or with the Supabase CLI.
4. Configure email confirmation and allowed redirect URLs in Supabase Auth.
5. Promote a trusted account to administrator in the SQL editor, for example:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'admin@example.com';
   ```

The database uses row-level security for account records and restricts user updates to their own profile name. Admin status changes and request decisions are protected by database policies. Contact messages are stored for review; email delivery is not configured.

## Financial and demo limitations

This prototype does not connect to a custodian, bank, card processor, brokerage, or payment gateway. Deposits, withdrawals, and investment selections create review requests only; neither approval nor submission transfers funds or places trades. Live balances are therefore unavailable. Do not enter bank details, card data, passwords, or other sensitive payment information.

Investment options are examples, not verified products or personal financial advice. Returns are variable, losses are possible, and no return is promised or guaranteed. Demo data is sample content and must never be presented as real customer or performance data.
