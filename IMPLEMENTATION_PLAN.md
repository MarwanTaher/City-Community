# City-Community · Implementation plan for On Our Block

## 1. Requirements

Deliver a mobile-friendly web app for one neighborhood, one street and two buildings. A resident should be able to borrow a drill, hire someone to fit shelves, or organize a café performance from the same feed. Each journey includes the conversation, agreement, status updates and follow-up. The first release is invitation-only.

| ID | Requirement | Acceptance example |
|---|---|---|
| R01 | Sign in, recover an account, choose a display name and optional photo, and join communities through expiring invitations. Residents can propose a group. An operator approves its name, parent and boundary. | A resident belongs to Building A and Maple Street. Joining the street gives no access to Building B. Two attempts to redeem the same invitation produce one membership. |
| R02 | Provide Building, Street and Neighborhood feeds in newest-first order. Support Ask, Offer, Organize and Announce. Display audience, compensation and status before posting. | Widen a drill request to the street after previewing the new post. A street member sees the request and a fresh discussion. Earlier building replies stay in the building. When the request is filled, both posts show it as covered. |
| R03 | Allow a resident to act personally or as an authorized shop, venue or performer. Organizations can respond to requests and publish announcements. | A café manager can offer the café as host. A second manager sees the event commitment but cannot read the first manager’s personal drill conversation. Residents can mute promotional announcements. |
| R04 | Support public-to-audience replies, first-contact message requests, participant-only conversations, blocking and an in-app inbox. | Declining a message request opens no chat. Accepting opens one thread. Blocking stops new contact, including repeat requests, while a pending agreement retains a private route to support. |
| R05 | Support free loans, expenses-only favors and paid jobs. Record the terms and explicitly accept changes. | Lender and borrower agree on a drill and return date, choose a lobby pickup, extend the date and confirm return. An added expense needs the requester’s approval. |
| R06 | Providers can quote a scope, price and currency. The customer accepts a revision and confirms completion or disputes it. | An accepted shelf-fitting quote remains visible after a new materials charge is proposed. Declining the change leaves the accepted price intact. |
| R07 | Collect a venue commitment, performer commitment and seat pledges for a dated event with a capacity, threshold and deadline. | With both hosts committed and 19 of 20 required seats pledged, the twentieth confirms the event exactly once. A date change asks affected participants to reconfirm. Cancellation reaches attendees through the inbox. |
| R08 | Show optional thank-yous for favors and separate reviews of completed paid services. | Both parties approve the text and audience of a thank-you. One customer can review one completed booking once. Shelf-fitting reviews contribute only to that service’s displayed score and count. |
| R09 | Restrict resident location, pickup details, files and moderation evidence to their intended audiences. Provide reports, appeals, membership revocation, session revocation and account deletion handling. | An unrelated resident opening an attachment link is denied. A local moderator reported by a neighbor cannot view or handle that case. Moving out removes access to the former building feed. |
| R10 | Support small screens, keyboard operation, retries and useful operational feedback. | At 360 px wide a resident can accept an offer and report a problem. Retrying after a connection drop creates one agreement and one notification per intended recipient. A failed reminder can be retried by an operator. |

**Release boundary.** Pilot fees and expenses are recorded as agreed amounts. Participants settle directly. Events accept free pledges. Defer card processing, escrow, deposits, live GPS, public resident search, native apps and ranked feeds. Use synthetic identities until the pilot owner signs off on the operational decisions in section 7.

## 2. Target repository structure

Keep the existing README and this plan. Paths below describe the intended tree. Add each directory with its first working feature. The numbers identify the step that first owns it.

~~~text
.github/workflows/check.yml              01  repeatable checks on pull requests
package.json, pnpm-lock.yaml, .nvmrc     01  tools, scripts and exact runtime
.env.example, .gitignore                 01  environment contract and local exclusions
src/
  app/
    (auth)/sign-in/, auth/callback/      02  authentication and session establishment
    (member)/communities/, feed/         03–04  membership and selected audience
    (member)/posts/[id]/                 04  replies, widening and offers
    (member)/inbox/, agreements/[id]/    05–06  conversations and private terms
    (member)/profiles/[id]/              03, 07  people, managed profiles and services
    (member)/events/[id]/                08  commitments, pledges and changes
    (member)/settings/, moderation/      02, 05, 09  account controls and case queues
    api/files/[id]/route.ts              04  authorized private media reads
  components/                            01  shared controls and accessible forms
  features/
    identity/, communities/, profiles/   02–03
    feed/, messaging/, moderation/       04–05
    agreements/, loans/, jobs/, reviews/ 06–07
    events/, notifications/              05, 08
  lib/
    supabase/                            02  browser, request-scoped server and worker clients
    validation/, time/                   01 onward  shared input and clock helpers as needed
worker/                                  05  outbox delivery, deadlines, reminders and expiry
supabase/
  config.toml, migrations/, seed.sql     02 onward  schema, policies and synthetic fixtures
tests/
  unit/, integration/, e2e/              01 onward  rules, real DB boundaries, browser journeys
docs/
  operations.md                          09  deployment, restore, reports, deletion and incidents
~~~

Within a feature, put UI in components, input schemas in schema.ts and server mutations in actions.ts as needed. Keep multi-row state transitions in versioned SQL functions and migrations. UI routes call the same feature operations exercised by integration tests. If payments are later approved, add a payments feature keyed by booking ID and separate payment state from job completion. A future native client can reuse the same database contracts.

## 3. Tools, dependencies and setup

| Layer | Use | Add in |
|---|---|---|
| Runtime and UI | Node.js LTS, pnpm, TypeScript strict mode, Next.js App Router, React, plain CSS modules, Zod for untrusted form input | 01 |
| Data and identity | PostgreSQL, Supabase Auth with email sign-in, Supabase private Storage, @supabase/supabase-js, @supabase/ssr. Use SQL migrations with the local Supabase CLI and Docker for local services. | 02 |
| Jobs | A separately runnable TypeScript worker from the same repository, tsx runtime, PostgreSQL outbox and a bounded polling interval. Start with one worker. | 05 |
| Testing and CI | ESLint, TypeScript compiler, Vitest, Playwright Chromium, @axe-core/playwright, GitHub Actions on a Docker-capable Linux runner | 01; add accessibility checks with the first form |
| Pilot hosting | Next.js web process, long-running worker and a managed Supabase project in an approved region. Use separate staging and production credentials. | 09 |

At bootstrap, choose mutually supported stable versions, record exact Node and pnpm versions, commit the lockfile and use frozen installs in CI. Keep setup additive in this existing repository. Put fake values in .env.example for the Supabase URL, public client key, server-only worker key and app origin. Put real local values in ignored environment files and hosted values in deployment secrets. Run local email flows against the development mail inbox.

**Command contract.** The implementing agent creates these package scripts in the step that introduces their dependency. They are deliverables, not commands already supplied by this documentation-only repository.

~~~sh
pnpm install --frozen-lockfile
pnpm db:start           # start the local Supabase stack
pnpm db:reset           # rebuild LOCAL test database from migrations + seed
pnpm dev                # web process
pnpm worker             # second terminal, from step 05
pnpm check              # lint + typecheck + unit tests + production web build
pnpm test:integration   # real local database, Auth and Storage
pnpm exec playwright install chromium
pnpm test:e2e           # start test web/worker processes, run browser journeys
~~~

Guard db:reset against remote targets. Have CI run checks on a freshly migrated database. Frontend and integration tests use ordinary signed-in clients for user actions. Reserve privileged credentials for fixture setup and narrowly scoped worker or operator operations.

## 4. Data contracts to implement

| Owner | Records and invariants |
|---|---|
| Identity and communities | profiles, communities(parent_id, kind), memberships(user_id, community_id, role, revoked_at), invitations(token_hash, expires_at, redeemed_at), group_proposals, organizations, organization_managers, services. Unique active membership per user/community. Redeem an invitation and create membership in one transaction. |
| Feed and messaging | requests for shared fulfillment status; posts(request_id, community_id, author_id, acting_org_id, kind, compensation, created_at), replies(post_id), media, subscriptions, contact_requests, threads, thread_members, messages, blocks. Authorize replies against their own post. A wider post exposes only explicitly approved content. Keep narrower post IDs and attachments private. |
| Agreements | offers, agreements(request_id, accepted_offer_id, type, status), agreement_participants, revisions(agreement_id, version, terms, proposed_by), approvals, handoff_details(expires_at). Only one active fulfillment for a single-item request. Store amounts in integer minor units with currency, due times in UTC and display timezone alongside local event times. |
| Events and reputation | events, event_versions, actor_commitments, seat_pledges, thank_yous, service_reviews. Unique pledge per attendee/event/version for one pilot seat; unique review per booking. Record approvals for the exact version of a thank-you. |
| Operations | outbox, inbox_items, reports, case_evidence, case_assignments, appeals, audit_log. Give retriable commands an idempotency key and payload fingerprint. A unique event/recipient key prevents duplicate inbox items. Avoid logging private message content, exact addresses or invite tokens. |

For each migration, ship table constraints, indexes supporting the feature’s queries, row-level policies and integration tests together. Serialize competing accepts or pledges on the request/event row. Commit the state change and outbox record together. Report stale revisions to callers and let them reload the current terms.

## 5. Agent execution sequence

Start from current main. Implement in order on a feature branch per step or equivalent small reviewable commits. For each step, run its tests plus existing checks, record the changed paths and commands in the PR, and provide either the browser steps or test output that proves the exit condition. Advance after the gate passes. External pilot decisions in section 7 do not block local implementation.

### 01 · Bootstrap a repeatable application

**Depends on:** existing repository only. Initialize the Next.js application in place, wire scripts and CI, add a responsive shell with Feed, Communities and Inbox navigation, and document local startup in README. Create a smoke test that opens the home page and focuses the first navigation link using the keyboard.

**Gate:** a clean checkout installs from the lockfile, pnpm check passes, and the smoke test runs in CI. Record the Node/pnpm versions and local URL.

### 02 · Identity, fixtures and private community boundaries

**Depends on:** 01. Configure local Supabase, sign-in callback, sign-out, account recovery and session controls. Add profiles, communities, memberships, invitations and policies. Implement gated private routes, single-use redemption and membership revocation. Seed two buildings, one street, one parent neighborhood, a resident in each building, two residents in A, a moderator and a platform operator. Seed actual local Auth identities through a repeatable fixture script.

**Gate:** pnpm db:reset and pnpm test:integration run from scratch. Show concurrent invite redemption produces one membership; an expired code fails; a street-only resident cannot read building records; removing a membership takes effect on the next read even for an already signed-in client. Verify account recovery through the local mail inbox.

### 03 · Community management and resident/business identities

**Depends on:** 02. Implement the community picker, propose/approve/reject workflow, profile editing, service listing and acting-as selector. Only platform operators approve group creation. Validate parent kinds, check duplicates and record the decision. Seed a café with two managers, a pianist and a shelf fitter. Keep private personal profile fields separate from visible service information.

**Gate:** E2E propose a building, approve it and join it with a new invitation. A manager can edit the café, an unrelated resident cannot, and a manager can switch back to acting personally. Capture the audience shown on a resident profile.

### 04 · Feed, announcements, replies and audience changes

**Depends on:** 03. Build the feed query with stable cursor pagination on creation time plus ID. Implement post composer, explicit audience preview, detail view, replies, shared request status, subscriptions and widening. Deliver private media through an authenticated route with an access check on each request. Validate photo type and size and strip embedded location metadata before publication. Seed a drill ask, a paid shelf job and a café announcement.

**Gate:** two browser users see different feeds. A street resident can reply to the wider request but cannot fetch its building replies or original attachment. Muting the café suppresses promotional items for that resident. Verify media denial after move-out. Run integration and browser checks at mobile width.

### 05 · Conversations, reporting and notification delivery

**Depends on:** 04. Implement contact requests, accept/decline, thread membership, inbox, blocking and rate limits on invites, first-contact requests and promotional posts. Add report preview, evidence selection, assignment and a participant support channel. Implement a worker that leases due outbox rows, rechecks audience, delivers an inbox item, retries temporary failures with backoff and exposes exhausted jobs for operator retry. For the pilot, refresh inbox on focus and poll while open.

**Gate:** accept opens one conversation; a declined or blocked request cannot send a message. Report a building moderator and verify assignment outside that moderator’s control. Restart the worker after a delivery and prove the same recipient sees one notice. A revoked recipient gets no new building notice.

### 06 · First complete journey: borrow and return a drill

**Depends on:** 05. Add offers and a shared agreement card. Implement accept, handover, propose extension, approve/decline, report issue, confirm return and cancel before handover. Record optional pickup details privately and remove them after expiry. Connect request status across widened copies. Add a due reminder and a thank-you draft with text, audience and two approvals; editing resets approvals.

**Gate:** run a browser test as borrower and lender from request through published thank-you. Run real database tests for two simultaneous accepted offers, repeated acceptance after a disconnect, rejected expenses, expiry and a late reminder after return. Expect one agreement, no surprise expense, no stale reminder and no public pickup data.

### 07 · Second complete journey: paid shelf fitting

**Depends on:** 06. Reuse agreement participants and revisions. Add itemized scope, price/currency, quote expiry, accept, start work, propose completion, dispute and resolve. Apply a change only after the other party approves the exact revision. Transfer no money. Implement one verified customer review per completed service booking, provider response, average and review count. Display thank-yous and paid reviews in separate profile sections.

**Gate:** book shelf fitting, reject an extra charge, complete at the agreed price and leave a review. Then exercise the dispute path. Integration tests reject an expired quote, stale revision, duplicate review, unrelated reviewer and review before completion. A moderator handling a dispute records the reason and outcome.

### 08 · Third complete journey: confirm a café event

**Depends on:** 05 and 03; implement after 07 for a single-agent handoff. Build the event form, venue and performer offers, organizer acceptance, commitment display, pledge/withdraw controls, deadline expiry and cancellation. Confirm under a transaction lock when both actors and the seat threshold are committed and capacity allows it. Changing time, venue or performer creates a new version, notifies participants and requires fresh commitments/pledges. Hide attendee names from the feed.

**Gate:** E2E organize a jazz night and bring it to confirmation. Integration tests cover the last seat under concurrency, withdrawal before confirmation, deadline expiry and retries. Cancel the pianist after confirmation and show that the old confirmation is no longer active and affected attendees receive one update.

### 09 · Release rehearsal and pilot operations

**Depends on:** 01–08. Document deployment of web, worker, migrations, secrets, backups and rollbacks. Enforce MFA for privileged operations, test session revocation, implement deletion requests, evidence retention, appeal routing and access logs. Run keyboard and accessibility checks on all three journeys. Add aggregate counters for fulfillment, first useful offer, completed jobs, returned loans, attended events (organizer records a count), unresolved cases and recipients who later help someone.

**Gate:** run the full command contract against synthetic staging data; demonstrate a backup restore in isolation; time a membership removal and confirm former-member access is gone across feed, media and pending notifications. Exercise a failed reminder, an appeal and one account deletion. Document results, responsible pilot operator, recovery targets and launch decision in docs/operations.md. Deploy to production and invite real people only with owner authorization.

## 6. Definition of pilot readiness

One tester can follow the README from a fresh checkout. Three browser journeys pass using distinct accounts. Real database tests cover access boundaries, state transitions and concurrency. The pilot operator can resolve a dispute, handle an appeal, retry a failed job and restore the service. No real resident credentials, messages or addresses appear in repository fixtures or test artifacts. Track whether first-time recipients help someone else within 30 days using recipients with the full observation window; pair that measure with interviews about requests that received no response.

## 7. Open decisions and working defaults

| Decision | Working default for development | Who decides and by when |
|---|---|---|
| Pilot location, timezone and currency | Configurable per deployment. Seed a fictional street, Europe/Warsaw and PLN solely for fixtures. | Pilot owner before recruiting residents. |
| Verification and moderation staffing | Single-use physical invitations via building contacts; synthetic operator and moderator in development. | Community lead names invitation distributors, independent appeals contact, response coverage and abuse limits before live invitations. |
| Hosting, backups and retention | Local Docker first. Use configurable expiry; seed handoff expiry at 48 hours after closure for tests. Keep case evidence separately access-controlled. | Owner selects provider, region, budget, retention/deletion periods, incident contact and restore targets before storing real data. |
| Cancellations and disputes | Free event pledges; direct settlement for paid jobs. Preserve accepted terms and give both parties a support path. | Pilot owner sets late-cancellation and dispute policy before paid jobs are enabled. Payments, insurance and deposits require a later product decision. |
| Eligibility and launch audience | Closed adult pilot by invitation. Public web pages and youth participation are outside the first release. | Owner confirms eligibility, moderation capacity and launch terms before inviting real users. |
