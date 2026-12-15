# On Our Block

A local, interactive neighborhood bulletin for borrowing tools, finding paid help and organizing events. All seeded people, businesses and locations are fictional. Explore Oakwood as eight fictional residents, organizers and service providers. The app starts with two buildings on Maple Street, a café show two pledges away from confirmation, and a neighbor profile with a thank-you and a verified service review.

![The neighborhood bulletin on desktop](docs/desktop.webp)

## Resident accounts and business profiles

Steps 2 and 3 are available in the [authenticated local pilot](docs/accounts.md). This mode provides email sign-in and recovery, revocable building memberships, proposal review, editable resident profiles and delegated business accounts. For the original switchable-identity demo, use the commands below.

## Run the demo

Install Node.js 24 and run these commands from the repository root.

~~~sh
npm ci
npm run dev
~~~

Open **http://127.0.0.1:3000**. The first request creates and seeds a local SQLite database at `.demo/community.sqlite`. Changes survive refreshes and server restarts. The app and artwork work locally after package installation. To restore the fixtures, stop the server, run `npm run db:reset`, then restart it.

Use the avatar at the top right to switch demo identities. The default resident is Demo Lender. The phone menu contains the feed, communities, inbox, profile and community shortcuts. [See the mobile interface](docs/mobile.webp).

## Try three journeys

| Journey | Try it |
|---|---|
| Borrow a drill | As Demo Lender, open Demo Borrower’s drill request and offer a loan. Switch to Demo Borrower and accept it. As Demo Lender, enter handoff details and start the agreement. As Demo Borrower, mark it returned. Demo Lender confirms completion. Demo Borrower can send a thank-you that Demo Lender approves on his profile. |
| Hire a neighbor | As Demo Maker, open Demo Customer’s shelf-fitting post and quote a price in PLN. Switch to Demo Customer to accept. Try proposing and declining a change, then start the work as Demo Maker, propose completion and confirm as Demo Customer. Demo Customer can leave one paid-work review. |
| Confirm an event | Open Jazz in the courtyard as Demo Lender and pledge. Switch to Demo Steward and pledge the sixth seat. The event confirms and attendees receive inbox updates. Demo Corner Café or Demo Pianist can cancel the event. |

Visit Demo Maker’s profile from her feed card to see the separate thank-yous and paid reviews. Use **Request to message**, switch to Demo Maker, and accept in Inbox. Communities lets residents propose a group or redeem a one-time invitation. Demo Steward is the demo steward for proposals, invitation codes and private reports.

## Implementation and verification

Next.js App Router, React, TypeScript, Lucide icons and Node’s built-in SQLite driver. The server validates community membership and agreement participation and applies mutations within SQLite transactions. Demo sessions use HTTP-only cookies. A browser can deliberately switch to any fictional identity. Keep this mode bound to loopback and use synthetic data.

~~~sh
npm run check
npx playwright install chromium
npm run test:e2e
~~~

The check command runs TypeScript, database workflow tests and a production build. Playwright starts the built app on port 3218 using its own resettable test database. Set `DEMO_CHROMIUM` to an installed Chromium executable if needed. CI runs both commands.

| Location | Responsibility |
|---|---|
| src/app/page.tsx and style.css | Responsive feed, audience selection, post details, profiles, agreements and inbox |
| src/app/api/demo/route.ts | Local-only HTTP boundary, demo identity selection and state refresh |
| src/lib/schema.ts and seed.ts | Schema and deterministic fictional relationships |
| src/lib/actions.ts and database.ts | Transactional workflows, audience checks and visible data |
| tests | Workflow and browser coverage |

## Path to a resident pilot

The [implementation plan](IMPLEMENTATION_PLAN.md) describes the broader PostgreSQL/Supabase pilot. This demo uses SQLite and an identity switcher to make multi-person scenarios reproducible on one computer. Hosted authentication and MFA, production moderation and appeals staffing, backups and deletion policies, private file uploads and payment processing are outside the local demo. Payments are recorded as quotes only.

## License

[MIT License](LICENSE)
