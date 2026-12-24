# Self-Sustainability Programme: implementation plan

Source: James Bowser's letter on self-sustaining communities. Written 24 December 2026 against the code as it stands today.

**Receive. Build. Grow. Repay. Give back. Repeat.**

## 1. What this plan delivers

An orphanage anywhere can apply, be verified, receive funding for a business, repay it as the business earns, and then help fund the next orphanage. The public can see that chain grow, using only real records.

Two rules apply to every phase:

- **Children first.** Food, education, healthcare and housing come before any repayment or contribution. The system must enforce this, not just say it.
- **No live lending until lawyers approve it.** Phases 4 and 5 are built and tested behind a switch that stays off until section 6 is signed off.

## 2. Where we are today

| James's request | State | What is missing |
|---|---|---|
| 1. Show our own community | Partly built | Projects, businesses, production records and a sustainability tracker exist. They need real content. |
| 2. Pay-it-forward funding | Foundations only | Loan records with repayment schedules, and transfers between organisations, exist. No agreements, reserves or eligibility rules. |
| 3. Application portal | Built (Phase 1) | Not live yet. Applicants can only open an application on the device they started it on. |
| 4. Orphanage dashboard | Not built | Approved orphanages have no login. |
| 5. Global impact dashboard | Partly built | A public impact page and communities map exist. They do not cover other orphanages. |
| 6. Admin management | Partly built | Applications, organisation checks and publishing are done. Funding, agreements and repayments are not. |
| 7. Vision across the site | In progress | New landing page sections are part of this work. |

**Changed from the letter:** identity checks are done by the foundation's own staff instead of Persona. James should confirm he is happy with that.


## 3. Phases

Each phase ends with something usable. Do not start a phase before its "Needs" are met.

| Phase | Result | Needs |
|---|---|---|
| 0 | What is already built is live | Server settings |
| 1 | An orphanage can go from application to the public lineup | Phase 0 |
| 2 | The website tells the full story | Content from Leon |
| 3 | Approved orphanages have their own dashboard | Phase 1 |
| 4 | Agreements, funding and repayments | Phase 3, legal approval to switch on |
| 5 | Reserves and pay-it-forward | Phase 4, James's rules |
| 6 | Global impact dashboard and map | Phases 1 and 3; money figures need 4 and 5 |
| 7 | Security review and launch | All phases being launched |

Phase 2 can run at the same time as Phase 1. Phase 6 can start with non-money figures after Phase 3.

### Phase 0: Put existing work live

- Commit and push the programme pages, application portal and identity check.
- Set `IDENTITY_ENCRYPTION_KEY` and file storage on the server. Keep a backup of the key.
- Connect a real mail account (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). Without it no email is ever sent.
- Run the background worker. It is switched off because of hosting cost. Without it only two kinds of email go out, sent by the API itself: password links and links to open an application on another device.
- Create a separate test database. The local server file points at the live one.
- Try the identity check on a real Android phone and a real iPhone.

**Done when:** a test applicant completes an identity check on the live site and receives the result by email.

### Phase 1: Application review and verification

**Built 24 December 2026.** Not live until Phase 0 is done.

**Admin screens**
- Application review page: every section, documents, timeline, notes and decisions. The list already links to it, but the page does not exist.
- Organisation verification: a checklist covering registration number, registration document, address, contact call and safeguarding policy. Record who checked each item and when.
- Publish and unpublish on the lineup, with queue position.

**Applicant screens**
- Real document and photo uploads: type and size checks, encrypted storage, private links.
- Status timeline and replies to "more information needed".

**Backend**
- Organisation checks and documents are stored on the application itself, so each change is saved together with its history. `org_verified` is set only after all five checks pass and a founder or director confirms.
- Publishing requires consent, identity verified, organisation verified and the status "awaiting funding". Losing any of them hides the home at once.
- Files are limited to 4 MB each and 30 per application.
- Emails for: submitted, information needed, approved, declined, awaiting funding, published. They wait in the queue until the background worker runs. Set `APPLICATION_NOTIFY_TO` to tell staff about new applications.
- Still open: how long to keep documents of declined applicants, and a way to reopen an application on a new device.

**Done when:** a test orphanage moves from draft to the public lineup using screens only. An applicant without consent cannot be published. Private documents never appear in a public response.

### Phase 2: Tell the story

- Landing page: the cycle, how our own community earns, the route for orphanages, the chain and the roadmap. **Built with this plan.**
- Feature real farm, poultry and business updates from Leon through the existing approval flow.
- Bring `/sustainability-program` in line with the landing page design.
- Replace the fixed numbers in the landing page fallbacks with confirmed figures.

**Done when:** James and Leon have approved every public claim and photo.

### Phase 3: Orphanage dashboard

**Built 24 December 2026.** Not live until Phase 0 is done.

**Approach:** each approved orphanage becomes a *partner* inside the foundation's own account, not a separate website. This is quicker to build and lets the foundation oversee everyone in one place. A partner can be moved to its own site later, because the platform already supports several organisations.

**Backend**
- New `Partner` record, created from an approved application.
- New role `partner_manager`, limited to one partner. The current permission scopes are organisation, community and project, so a `partner` scope is added.
- New `PartnerReport`, `PartnerMilestone` and `AssistanceRequest` records.

**Screens (`/partner`)**
- Overview, profile, milestones, monthly report (income, costs, children supported, photos), requests for help, achievements and messages.
- Achievements are text only. A founder or director approves each one before it is public.
- Messages and requests for help are one feature: a request is a conversation.
- Staff side (`/admin/partners`): partner list, overdue reports, report review, milestones, replies and logins.

**How it works**
- A founder or director sets up the dashboard from an approved application, then creates a sign-up link and sends it to the home privately. The link works once, for 7 days.
- Each home reports in its own currency. Amounts are never converted.
- Reports are due on the 10th of the next month (`REPORT_DUE_DAY` in `shared/schemas/partners.ts`).
- Nothing about funding or repayments is shown. That is Phase 4.
- Password reset built 24 December 2026 (`/forgot-password`). Links are emailed, work once and last one hour. A reset signs every device out and does not skip two-step sign-in.
- Applicants can open their application on another device through an emailed link (`/apply`, "Already started?"), and can close it on a lost one.
- Still open: reminder emails for late reports.

**Done when:** automated tests prove partner A cannot read or change anything belonging to partner B. A monthly report can be submitted from a phone on a slow connection.

### Phase 4: Agreements, funding and repayments

**Switched off by default. Turning it on requires section 6.**

**Built 24 December 2026, switched off.** The switch is `FUNDING_LEGAL_SIGNOFF` on the server. Set it to `true` only when the advice in section 6 is on file.

**How it works**
- Staff pages: `/admin/funding`. Home page: `/partner/funding`.
- One person prepares, a founder or director who did not prepare it signs, then the home signs. The text is then fixed and checked before every payment.
- Each payment goes through three steps: request, approval by someone else, and recording by someone who did not approve it. Amounts at or above `DUAL_APPROVAL_THRESHOLD_CENTS` need two approvers.
- The system never sends money. Staff send it from the bank and then record it.
- What a home owes is read from the ledger. It is not stored anywhere else. This replaces the plan to reuse the older loan record, whose stored balance could drift; that record's two faults are fixed as well.
- Pausing works even when the switch is off.
- There is no interest field. If James decides to charge interest, this must be built and reviewed by the lawyer.
- Amounts are in the foundation's currency, not the home's.

- `FundingAgreement`: versioned text, amount, schedule, signatures from both sides, and a locked copy once signed.
- Funding released in stages against milestones. One person requests, a different person approves.
- Reuse the existing loan record and ledger. Two changes are needed first: every repayment must be tied to a real ledger entry, and simultaneous repayments must not overwrite each other.
- Repayment pause: a partner can ask, and staff can grant, a pause when children's needs are at risk. No automatic penalties.
- Partner screens: funding received, balance, schedule, receipts, report a payment.
- Staff screens: agreements, releases, upcoming and late repayments.
- Repayments are recorded by staff after they arrive in the bank. Online collection is a separate decision.

**Done when:** the balance always equals funding released minus confirmed repayments, checked against the ledger. Nobody can approve their own request. With the switch off, no money action works, including through the API.

### Phase 5: Reserves and pay-it-forward

- `SustainabilityAssessment`: a regular review of income, essential costs, reserve and trend, using approved reports.
- Reserve rule: a contribution cannot be created if it would take a partner below its reserve.
- Eligibility needs a passed assessment **and** staff approval. It is never automatic.
- `PayItForwardContribution`: who gave, who received, the calculation used, approval and ledger entries.
- Recipients come from the public lineup, so the chain is always traceable.

The reserve size, contribution share and definition of surplus are settings with **no default**. The feature refuses to run until James sets them.

**Done when:** tests cover a partner just above, at and below the reserve. Every contribution can be traced from giver to receiver.

**Built 24 December 2026, switched off.** The switch is `PAY_FORWARD_LEGAL_SIGNOFF` on the server, separate from the one for funding. Set it to `true` only when the advice in section 6 is on file.

**How it works**
- Staff pages: `/admin/pay-forward`. Home page: `/partner/give-back`.
- The rules (reserve, meaning of surplus, share, months reviewed, how long a home gives, and the fund) start empty. A founder or director enters them and a different one confirms them. Nothing can be reviewed before that.
- A review uses approved monthly reports in a row, and a reserve that staff saw on a bank statement. A second person approves it.
- A gift can never be more than the agreed share of the surplus, or more than the reserve can spare. A month's surplus can be shared only once.
- A home that is late with reports or repayments, or paused, is not asked.
- The home must agree to each gift, and may say no. James's letter calls the contribution a contractual duty, so the lawyer must say whether it may be binding. This version does not enforce it.
- Reviews are in the home's currency. The money is recorded in the foundation's currency when it arrives, so no exchange rate is guessed.
- The receiving home must be on the public lineup. The money is held in its own ledger account until it is passed on, and the fund cannot be used for lending.
- The system never sends money.

### Phase 6: Global impact dashboard and map

**Part 1 built 24 December 2026** (`/impact`): homes in the programme, children, countries, homes waiting for funding, the world map and success stories. Not live until Phase 0 is done.

**Part 2 built 24 December 2026:** money totals, homes funded, homes earning from their project, self-sustaining homes, and the lines showing who helped whom. They stay at zero until funding is switched on (Phases 4 and 5).

**How part 2 works**
- Money is added up from the ledger. If the ledger and the funding records disagree, the money totals are hidden and an error is logged.
- A money total appears only once it covers at least three homes. With one or two, it would tell the public what a single home borrowed or repaid.
- A line is drawn only for a completed gift, and only while both homes are public. No amount is shown on it.
- "Homes earning from their project" replaces "businesses established". It counts homes whose newest approved report shows project income, because no separate record of a partner's business exists.

**How part 1 works**
- The map has one pin per country, placed in the middle of the country. No home's location is ever sent to the browser.
- Only homes that meet the public lineup rules are named. Totals count every active partner home, including those that chose not to be named.
- Children come from the newest approved report of each active home.
- Country names are typed by applicants, so `server/src/util/countries.ts` matches spellings. A name it does not know is listed without a pin.

Every figure is calculated from records. None can be typed in by hand.

| Figure | How it is counted |
|---|---|
| Orphanages supported | Partners with at least one confirmed funding release |
| Children benefiting | Latest approved report from each active partner |
| Funding given | Confirmed releases in the ledger, without reversed ones |
| Funding repaid | Confirmed repayments in the ledger |
| Homes earning from their project | Newest approved report shows project income |
| Self-sustaining communities | Partners whose latest assessment passed |
| Funds passed on | Gifts that reached the next home, from the ledger |
| Countries | Distinct countries of active partners |

- World map showing partners at country or region level only. Exact locations are never published, to protect children.
- Lines on the map linking each home to the one it helped.
- Success stories through the existing approval flow.
- Honest empty states until there is real data.

**Done when:** each public figure matches a manual count from the database, and the map can be used by keyboard and on a phone.

### Phase 7: Launch readiness

- Independent security review of identity, partner and money features.
- Restore a backup in practice, not just on paper.
- Fix the roughly 30 server tests that already fail, so new failures are visible.
- Accessibility check and slow-network test on a low-cost Android phone.
- Staff guide and a trial run with one friendly orphanage before opening to everyone.

## 4. Order to build in

1. Phase 0
2. Phase 1, with Phase 2 content gathering alongside
3. Phase 3
4. Phase 6, non-money figures
5. Phases 4 and 5, switched off
6. Phase 7, then switch on after legal approval

Legal advice should start **now**. It will probably take longer than the software.

## 5. Decisions needed from James

| Decision | Blocks |
|---|---|
| Is staff review acceptable instead of Persona? | Phase 0 |
| Who may verify organisations and approve funding? At least two people are needed. | Phases 1 and 4 |
| Which countries open first? | Phase 1 |
| Is hosting for the background worker approved? | Phase 0 |
| Is any interest charged? | Phase 4 |
| How large must the reserve be? | Phase 5 |
| What counts as surplus, what share is given, and for how long? | Phase 5 |
| What happens if a partner cannot repay? | Phase 4 |

## 6. Legal approval before money moves

A qualified adviser should confirm, for the foundation's country and each partner country:

- whether this counts as regulated lending, and what licence or exemption applies
- whether a duty to contribute surplus is enforceable, and how it affects charity status
- rules on sending charitable funds abroad, and anti-money-laundering checks
- tax treatment of releases, repayments and contributions
- data protection for ID photos, selfies and information about children

## 7. Main risks

| Risk | How it is reduced |
|---|---|
| Repayments put pressure on children's care | Pause option, reserve rule, no automatic penalties, regular review |
| Fake orphanages | Identity check, organisation checklist, funding in stages |
| Published details endanger children | Region-level locations, consent, director approval |
| Public figures lose trust | Figures come only from records |
| One person controls the money | Separate request and approval |
| Emails silently not sent | Worker running before Phase 1, with failure alerts |
