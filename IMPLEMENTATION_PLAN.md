# On Our Block implementation plan

## Pilot outcome

Run a closed pilot on one street with at least two participating buildings, a local venue and a performer. Test whether a resident who receives help returns to help someone else. The pilot succeeds technically when each of the three journeys in the README can finish inside the app, including notices, negotiated changes and resolution of a problem.

## Product scope

| Surface | Pilot behavior |
|---|---|
| Communities | Residents can propose a building or street group inside a neighborhood. An operator checks its boundary and duplicates before opening it. Membership is explicit for each private group. Businesses can participate in approved street or neighborhood groups. |
| Feed | Ask, Offer, Organize and Announce posts. Show audience, compensation and status on each card. Free favors, expenses-only requests and paid jobs have distinct actions. Shops can answer requests, post events and publish opt-in announcements. |
| Communication | In-app replies, first-contact message requests, participant-only conversations and an inbox for updates. Residents choose announcement subscriptions. Widening a request creates a linked post with a preview and a fresh thread. |
| Fulfillment | Loans have agreed return dates, private handoff instructions, reminders and an issue action. Jobs have versioned quotes, acceptance, change approval and completion. Events specify venue, performer, capacity, minimum pledges and a decision deadline. |
| Profiles | Display name, optional photo and service offerings. Both parties approve the wording and audience of a public thank-you. One customer review per completed paid booking, attached to its service. Separate business and performer profiles can be managed by authorized members. |
| Excluded from pilot | In-app payments, escrow, refundable deposits, public member directories, live location and algorithmic feed ranking. Paid jobs can agree a price in the app and settle directly. Pilot events use free pledges. |

## Proposed architecture

Ship one mobile-friendly web app. Use TypeScript and Next.js for screens and server actions, PostgreSQL for durable state, managed authentication, private object storage for photos and a background worker for reminders and notifications. Keep the first release as one application with a shared authorization layer. Choose hosting region, backup schedule and recovery target before collecting pilot data.

Model communities, memberships, profiles, organization managers, posts, offers, loan agreements, service bookings, quote revisions, events, commitments, pledges, threads, messages, reviews, thank-yous, reports and audit entries. Every private object has an explicit audience or participant relation. Permission to manage a café does not grant access to its manager’s resident conversations.

| Workflow | State and consistency rules |
|---|---|
| Loan | Open → accepted → handed over → returned. Either party can raise an issue. Only one accepted offer can fulfill a single-item request. Extensions require agreement. |
| Job | Requested → quoted → accepted → underway → completion proposed → completed. Keep prior accepted terms readable. A disputed completion goes to resolution. Review eligibility begins at confirmed or resolved completion. |
| Event | Gathering commitments → confirmed, expired or canceled. Confirm atomically when venue, performer and minimum seats are committed before deadline. Cap seats, deduplicate retries, release withdrawn seats and reconfirm material changes. |
| Notifications | Write the state change and queued notice in the same transaction. Deduplicate delivery by event and recipient. Recheck access before sending. Keep sensitive details out of notification previews. |

## Delivery milestones

Indicative sequence for two full-stack builders with part-time design and community operations. Weeks are estimates. Advance when the exit checks pass.

| Milestone | Work | Exit check |
|---|---|---|
| 1 · Weeks 1–2 | Interview residents, a venue, a performer and a local provider. Prototype the three journeys. Implement sign-in, membership, audience selector, private feed and group announcements. | Two test buildings can post and read within their own groups. Former members lose access across feed, search, attachments and notifications. Residents can correctly identify who will see a post. |
| 2 · Weeks 3–4 | Ship offers, message requests, agreement cards, loan reminders, accepted handoffs and thank-yous. Add block/report and a staffed moderation queue before inviting real residents. | Two residents finish a drill loan, extend the return date, and choose whether to publish a thank-you. A blocked user cannot reinitiate contact. |
| 3 · Week 5 | Add service profiles, quote revisions, completion, private disputes and booking-linked reviews. | Walk through shelf fitting with an added materials cost. Both parties see the accepted revision. A second review or an unrelated reviewer is rejected. |
| 4 · Week 6 | Add venue and performer commitments, seat pledges, deadline processing, cancellation and reconfirmation. | Two people pledging the last seat simultaneously cannot overbook. Canceling the pianist alerts confirmed attendees and updates the event status. |
| 5 · Weeks 7–8 | Run accessibility and mobile checks, restore a backup, rehearse moderation and incident response, and pilot in stages. Start with a tool exchange, then a paid job and a café event. | A named operator owns each open issue. Review completed journeys and interview residents who abandoned one before deciding whether to expand. |

## Privacy, security and community operations

- Verify building access using expiring, single-use invitations delivered through a trusted building contact. Document move-out revocation. A membership badge describes the check performed.
- Enforce audience and participant access on every server-side read and write, including file downloads. Default to private storage, encrypt transport and stored data, and require multifactor authentication for privileged accounts.
- Let residents choose a lobby or public meeting point. Collect exact addresses only when a participant elects to share one. Implement expiring structured handoff details separately from agreement history. Disclose how long chat, backups and dispute evidence persist. Assign an owner to deletion requests and test the deletion path.
- Building moderators can handle community posts. A platform moderator handles private reports and conflicts involving local admins. Show users the excerpts sent with a report. Restrict staff access to assigned cases, log access, provide appeals and preserve a private route for resolving an open booking after blocking.
- Rate-limit invitations, messaging and promotional posts. Provide account recovery, device-session revocation and an incident contact. Before enabling money movement, review payment, cancellation, refund and dispute obligations for the pilot location and select a hosted payment provider.

## Test and release

Run workflow tests with seeded resident, provider, business manager, performer, moderator and former-member accounts. Test cross-community isolation, wider reposts with private replies, duplicate submissions, simultaneous acceptances, expired invitations, cancellation, blocking and opt-in visibility. Exercise keyboard navigation, screen-reader labels and mobile network interruption during offer acceptance. Use synthetic data for development and staging. Deploy via reviewed changes, run migrations against staging, and rehearse a restore before production invitations.

## Pilot decision

Count distinct requests fulfilled, time to first useful offer, loans returned, jobs completed, events confirmed and attended, unresolved reports and repeat participation. Calculate the share of first-time recipients who help someone else within 30 days, using only recipients observed for that full window. Keep raw addresses and message text out of analytics. Review the counts alongside interviews with borrowers, providers and residents who got no response. Expand to the next street when fulfillment repeats beyond the organizers’ own favors and the team can handle disputes at the current scale.
