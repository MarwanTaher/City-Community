# Resident accounts and community management

The account-enabled local pilot uses Supabase Auth and PostgreSQL for identity, membership and business authorization. The standalone SQLite demo is still available with the original README commands. Select one mode when starting or building Next.js. The authenticated mode disables the demo identity switch endpoint and uses a separate SQLite file for the existing bulletin workflows.

## Start the authenticated pilot locally

Use Node 24, a running Docker daemon and the Supabase CLI (CI uses 2.75.0). Run the following in a fresh checkout.

~~~sh
npm ci
supabase start
npm run pilot:env
npm run pilot:logins
npm run dev
~~~

Open http://127.0.0.1:3000/account. The CLI applies migrations and local fixture SQL on initial startup. To rebuild the disposable local Supabase database, run `supabase db reset --local` while the web server is stopped, then run `npm run pilot:logins` again. This resets passwords, memberships, proposals and business profiles. To reset bulletin activity as well, remove only `.demo/pilot-bulletin.sqlite` and its journal files while the app is stopped. Run `supabase stop` after testing.

The env helper creates an ignored .env.local containing the local URL and public client key; it refuses to overwrite an existing file. To return to the standalone demo, remove the three pilot settings, then restart or rebuild Next.js. Private Supabase tables are accessible only through explicitly granted database functions. Every authenticated read and mutation checks the live Auth session. App data excludes email, verification material and private account information from other residents' directory cards.

## Fictional sign-ins

All eight accounts are fictional. Use the handle followed by `@example.test`. Read the matching generated password from `.demo/pilot-logins.json` on your machine. Running `npm run pilot:logins` generates fresh passwords for these local accounts. Keep the seeded instance on loopback. Hosted deployments must use separately provisioned accounts and must never apply supabase/seed.sql.

| Handle | Person and access |
|---|---|
| lender | Maple House resident and Demo Corner Café owner. Can delegate and revoke café management. |
| borrower | Maple House resident and second café manager. Can edit the café and its services. |
| maker | Maple House resident and Demo Workshop provider. |
| pianist | Pianist and manager of Demo Music Studio. |
| steward | Local bulletin moderator. Community approvals are handled by the platform operator. |
| reader | Cedar House resident. |
| customer | Street resident without building membership. |
| operator | Demo Operator, platform operator. Issues invitations, reviews group proposals and removes memberships. |

## Verify step 2

1. Sign in as Demo Customer and open the bulletin. The Maple House drill request is outside Demo Customer's audience.
2. In a separate browser profile, sign in as the operator. Generate a Maple House invitation. Redeem it as Demo Customer. Reopen the bulletin to see the drill request.
3. Remove Demo Customer's Maple House membership from the operator account. Refresh Demo Customer's existing bulletin tab. The request disappears. The old invite remains spent.
4. Sign in on two devices. Choose **Sign out other devices** on one. The other device loses access on its next request, including requests made with its previous access token.
5. On the sign-in screen use **Forgot password?**. Open the Mailpit inbox at http://127.0.0.1:54324, follow the message, choose a new password, and sign in again.

## Verify step 3

1. Propose a building within Maple Street. Include its boundary. Approve it as the operator, issue a one-time invitation and redeem it as a different resident. Rejection records the operator, time and reason. Duplicate active proposals or approved names under the same parent are rejected.
2. Edit a personal display name, bio or photo. The shared-community directory shows the public profile with an audience label. Photos are resized locally to a square JPEG; uploading attachments to feed posts is outside this step.
3. Switch **Acting as** to Demo Corner Café. Edit its profile or add and remove a service. A second manager sees the same café profile. Open the bulletin in this context to act for the café. Switch back to **Myself** to use the resident's own conversations.
4. As Demo Lender, delegate café access to another resident and remove it again. A manager who loses the grant can no longer load that organization on their next request. Only an owner can change managers.

## Checks

`npm run check` includes the database migrations tested in an embedded PostgreSQL engine with simulated Auth claims, plus the existing SQLite tests and production build. The separate GitHub Actions **accounts** job runs a real local Supabase stack and browser tests with separate sessions and email delivery. For the latter suite locally, start/reset a disposable Supabase instance, generate .env.local and the fixture logins, run `npm run build`, `npx playwright install chromium`, then `npm run test:pilot`. The tests change fictional memberships and Demo Pianist's password. Reset before repeating the suite.

The database migrations and fixtures are under supabase/. The account workspace is under src/app/account/, the authenticated bulletin adapter under src/features/account/, and the acceptance scenarios under tests/pilot/. The original bulletin storage, ranking, pagination and post attachments are outside these steps.
