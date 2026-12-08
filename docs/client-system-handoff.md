# Luma Films: Client System Handoff (native inquiry form + instant brochure)

Two lanes, same as the launch handoff: **CLAUDE CODE** tasks (save this file in the repo as `docs/client-system-handoff.md` and point Claude Code at Part 1) and **TRAVELLE** tasks (accounts and keys only you can touch). Part 2 can happen while Part 1 is being built. Nothing merges to `main` until Part 3 passes and Travelle says go.

Written December 7, 2026 against commit `b0c3f05`.

---

## What this replaces

Today `/contact` embeds a HoneyBook form (`src/app/(site)/contact/HoneyBookForm.tsx`), so every lead goes into HoneyBook and HoneyBook sends the brochure. HoneyBook is being cancelled by January 20, 2027. The record of clients and projects now lives in a Notion workspace called Client System.

After this build:

1. A couple submits a form that belongs to the site.
2. `/api/contact` creates her Client and Project in Notion and emails her a personal brochure link within seconds.
3. Her link opens `/brochure/[token]`, where she picks one package and any add-ons.
4. `/api/brochure` writes the pick to her Project and emails Travelle a notice.
5. Outside this repo: Claude sees the pick on its hourly check and prepares the contract, which waits for Travelle's approval. Follow-up emails, stage changes, contracts and invoices all happen outside this repo.

The site never sends a contract or an invoice, and it never changes a project's stage.

---

# PART 1: CLAUDE CODE BUILD CHECKLIST

Tell Claude Code: "Work through Part 1 of the client system handoff on a branch called client-system and confirm each item."

## 1.1 Ground rules

- [ ] Work on a branch named `client-system`. Do not merge to `main` and do not change production environment variables.
- [ ] One new dependency is allowed: `nodemailer` (plus `@types/nodemailer`). Talk to Notion with `fetch`, no SDK.
- [ ] Every secret is server-only. Nothing in this build uses a `NEXT_PUBLIC_` variable. Never log tokens.
- [ ] Never drop a lead. If Notion is down, log the full lead to the Vercel function log and still try to email Travelle the lead.
- [ ] Reuse the existing design tokens and components (`eyebrow`, `display`, `hairline`, `FaqList`, `CtaSection`). The form's look follows `design-reference/Luma Contact.dc.html`.
- [ ] When `process.env.VERCEL_ENV !== "production"`, every Project the site creates gets `Origin` = `Test` and a title that starts with `TEST `, so preview submissions are never mistaken for real leads.
- [ ] Preview deployments sit behind Vercel Authentication, so API routes on a preview need a signed-in browser. Scripts need a protection bypass token.
- [ ] API routes that send mail declare `export const runtime = "nodejs"`.

## 1.2 Environment variables

Add these to `.env.example` and the README checklist. Travelle sets the values in Vercel (Part 2).

| Name | Purpose |
|---|---|
| `NOTION_TOKEN` | Notion internal integration secret with access to the Client System page |
| `GMAIL_USER` | `lumaweddingvideos@gmail.com` |
| `GMAIL_APP_PASSWORD` | 16 character Google app password for that account |
| `BROCHURE_SECRET` | Long random string that signs brochure links |
| `NOTIFY_EMAIL` | Where "new inquiry" and "package picked" notices go |
| `LEAD_WEBHOOK_URL` | Existing. Keep it working as an optional second destination when set |

## 1.3 Notion client: `src/lib/notion.ts`

- [ ] REST base `https://api.notion.com/v1`, `Authorization: Bearer ${NOTION_TOKEN}`, and the `Notion-Version` header set to the current version in Notion's API docs. From version `2025-09-03` on, rows are created with `parent: { type: "data_source_id", data_source_id }` and queried at `/v1/data_sources/{id}/query`. Check the docs before writing the calls.
- [ ] IDs live in `src/lib/notion-config.ts` (they are not secrets). See Appendix B.
- [ ] Helpers: `findClientByEmail`, `createClient`, `createProject`, `getProject`, `updateProject`, `listPackages` (cache 5 minutes), `logActivity`, `isDateOpen`, `getEmailTemplate`.
- [ ] `isDateOpen(date)`: the date is taken when any Luma Films project has that `Event date` and either `Contract signed` or `Retainer paid` checked, ignoring rows where `Origin` is `Test` or `Luma stage` is `Archived`. One wedding per date.
- [ ] Use the exact property names and option names in Appendix B. A wrong option name makes Notion reject the write.

## 1.4 Native inquiry form: replace `HoneyBookForm.tsx`

- [ ] New client component `InquiryForm.tsx` on `/contact`. Fields: wedding date (required), your names (required), email (required), phone, venue ("Still deciding is fine"), how did you hear about me (select, optional), anything else (textarea, optional).
- [ ] The "how did you hear" options map to the Notion `Lead source` options: Instagram, Google, Referral, Vendor, The Knot, WeddingWire, Facebook, Other. Default when blank: `Website form`.
- [ ] Spam: a hidden honeypot field, and reject submissions that arrive less than 3 seconds after the form mounted. No CAPTCHA.
- [ ] Analytics per `docs/ANALYTICS.md`: `form_start` on first interaction, `form_date_entered` when the date is filled, `form_submit` on success with `has_venue` and `lead_source_page`. Remove the `form_submit` call from `SchedulerEmbed.tsx` so it is not counted twice.
- [ ] On success, route to `/contact/thanks`. On failure, show an inline message with a mailto link to `site.email`.
- [ ] Delete `HoneyBookForm.tsx` and the HoneyBook rules in `globals.css` once nothing uses them.

## 1.5 `/api/contact` (POST): order of operations

- [ ] 1. Validate, check the honeypot, and apply a simple per-IP rate limit.
- [ ] 2. Normalize: trim, lowercase the email, ISO date, and derive `firstName` as the text before " and ", "&" or "," in the names field.
- [ ] 3. Find the Client by `Email` where `Brand` is `Luma Films`, or create one.
- [ ] 4. Create the Project (properties in Appendix B). Title: `{names} Wedding`. Put the free text message and the raw submission in the page body. If the same client already has a project with the same `Event date` created in the last 24 hours, reuse it and do not create a second one.
- [ ] 5. Call `isDateOpen`.
- [ ] 6. Date open: send the brochure email (1.9) with her link (1.6), then `logActivity("Brochure email sent")`.
- [ ] 7. Date taken: send no brochure. `logActivity("Date conflict: brochure not sent")`.
- [ ] 8. Email Travelle a notice at `NOTIFY_EMAIL`: names, date, venue, email, phone, source, message, whether the date is open, and the Notion project link.
- [ ] 9. Forward to `LEAD_WEBHOOK_URL` if it is set.
- [ ] 10. Respond `{ ok: true }` once the lead is saved or logged. Return 502 only when Notion failed and the notice to Travelle also failed.
- [ ] Notion writes happen first. The two emails run in parallel. Target under 8 seconds end to end.

## 1.6 Brochure links

- [ ] Token = `{projectId}.{sig}` where `projectId` is the Notion page ID without dashes and `sig` is the first 20 characters of base64url HMAC-SHA256 of the project ID using `BROCHURE_SECRET`. Compare signatures with `timingSafeEqual`.
- [ ] Link = `${site.url}/brochure/${token}`. No database field is needed for the token.

## 1.7 Brochure page: `src/app/(site)/brochure/[token]/page.tsx`

- [ ] Dynamic server component. Invalid token or missing project returns `notFound()`.
- [ ] `robots: { index: false, follow: false }`, add `Disallow: /brochure/` in `robots.ts`, and keep it out of `sitemap.ts`.
- [ ] Copy comes from Appendix A, word for word. Prices come from Notion Packages, not from this file, so a price change in Notion shows up without a deploy.
- [ ] Greeting line with her names and wedding date from the Project.
- [ ] Exactly one package must be chosen. Add-ons are optional and multi-select.
- [ ] Hide an add-on when the chosen package already includes it (map in Appendix B). If an add-on name in Notion does not match the map, leave it selectable.
- [ ] Show a running total. The server recomputes the total. The client's number is never trusted.
- [ ] Offer the call as well: a link to `site.schedulerUrl` for couples who want to talk first.
- [ ] States: not picked yet (show the picker), already picked (show her selection and how to change it by replying to the email), contract signed (same as already picked).
- [ ] After a successful pick, show a confirmation. Draft wording, pending Travelle's approval: "Got it. I'll review your pick and send your contract, usually the same day. Nothing is charged today."
- [ ] Analytics: add `brochure_view` and `brochure_pick` (`package`, `addon_count`, `total`) to `src/lib/analytics.ts` and `docs/ANALYTICS.md`.
- [ ] Mobile first. Most couples will open this from the email on a phone.

## 1.8 `/api/brochure` (POST `{ token, packageId, addonIds }`)

- [ ] Verify the token and load the Project. Reject when `Contract signed` is checked.
- [ ] Load the chosen rows from Packages and confirm each is `Brand` = `Luma Films` and the right `Type` (`Package` or `Add-on`).
- [ ] Compute the total on the server from the Notion prices.
- [ ] Update the Project: `Package` relation = the package plus the add-ons, `Total` = the sum, `Proposal completed` = checked, `Next action date` = today. Do not touch `Luma stage`.
- [ ] `logActivity("Package picked: {package} + {add-ons}, total {total}")`.
- [ ] Email Travelle a notice with the pick and the Notion project link.
- [ ] Respond with the saved selection so the page can show the confirmation.

## 1.9 Mail: `src/lib/mail.ts`

- [ ] `nodemailer` over Gmail SMTP: host `smtp.gmail.com`, port 465, secure, auth `GMAIL_USER` and `GMAIL_APP_PASSWORD`.
- [ ] From `Luma Films <${GMAIL_USER}>`. Send both an HTML part and a plain text part.
- [ ] The brochure email's subject and body come from the Notion Templates row `Email 1b: Instant Brochure (instant on form submit)`, page ID `42f8b73d-981b-810b-90e7-fbcb0e591b2f`: subject from the `Subject` property, body from the page blocks. This lets Travelle edit the wording in Notion without a deploy.
- [ ] Render only paragraphs, line breaks, bold, italic and links. Ignore every other block type.
- [ ] Replace the fill-ins `{First client first name}`, `{Project date}` (written like "June 12, 2027"), `{Brochure link}` and `{Scheduler link}` in the subject and the body.
- [ ] Keep a built-in copy of the same wording as a fallback, used when Notion cannot be read. An inquiry with an open date always gets an email.
- [ ] If the row's `Active` box is unchecked, production sends the existing plain reply wording with no brochure link. Previews always use the brochure wording so it can be tested.

## 1.10 Thanks page and site config

- [ ] `src/lib/site.ts`: `email` becomes `lumaweddingvideos@gmail.com`. `schedulerUrl` becomes the Google Calendar booking link from Part 2. Until Travelle provides it, leave the current value.
- [ ] `SchedulerEmbed.tsx`: replace the HoneyBook embed with the Google Calendar booking page, embedded if it allows framing and as a button if not.
- [ ] Update the comment at the top of `contact/thanks/page.tsx`. The redirect now comes from the site's own form.

## 1.11 Copy that stops being true

Flag these to Travelle. Do not rewrite them without his wording.

- [ ] `contact/page.tsx`: the metadata description, step 01, the note under the form, and the reassurance strip all say the brochure and a reply come "within one business day". The brochure is now instant.
- [ ] Appendix A last line says "a guaranteed date, in writing". The contract now says typically 6 to 10 weeks and no later than 16. Suggested: "Your full film by a guaranteed latest date, in writing."
- [ ] `packages/page.tsx` lists Every Speech & Moment at $450. The HoneyBook brochure says $500. Add-on names also differ between the two (see Part 2.6).

## 1.12 Docs

- [ ] Update `README.md`, `.env.example` and `docs/ANALYTICS.md` for everything above.
- [ ] Add `scripts/test-lead.mjs`, which posts one fake lead to a given base URL and prints the response.

---

# PART 2: TRAVELLE (ACCOUNTS AND KEYS)

## 2.1 Notion key for the site
- [ ] In Notion, open Settings, then Connections, then "Develop or manage integrations". Create a new internal integration named "Luma site" with read, update and insert content.
- [ ] Open the Client System page, open the menu at the top right, choose Connections, and add "Luma site".
- [ ] In Vercel, open the lumafilms project, then Settings, then Environment Variables. Add `NOTION_TOKEN` with the integration's secret, for Preview and Production.

## 2.2 Sending as the Luma address
- [ ] Sign in to Google as lumaweddingvideos@gmail.com and turn on 2-Step Verification.
- [ ] Go to myaccount.google.com/apppasswords, create one named "Luma site", and copy the 16 characters.
- [ ] In Vercel add `GMAIL_USER` = lumaweddingvideos@gmail.com and `GMAIL_APP_PASSWORD` = those 16 characters, for Preview and Production.
- [ ] Changing that Google account's password cancels the app password. If you ever change it, make a new one and update Vercel.

## 2.3 Two more values in Vercel
- [ ] `BROCHURE_SECRET`: any long random string. A password generator is fine.
- [ ] `NOTIFY_EMAIL`: the address where you want "new inquiry" and "package picked" notices.

## 2.4 Booking link
- [ ] Create the 20 minute call booking page in Google Calendar on the Luma Films Google account and send the link. It replaces the HoneyBook scheduler everywhere.

## 2.5 Wording to approve
- [ ] The brochure email, in Notion: Templates, "Email 1b: Instant Brochure". Edit it there and tick Active when it reads right.
- [ ] The confirmation line a couple sees after picking (1.7).
- [ ] New lines for the contact page (1.11).

## 2.6 Prices and names to settle
- [ ] Every Speech & Moment: $450 on the website, $500 in the HoneyBook brochure. Which is right?
- [ ] Add-on names: the website says Second Shooter, Rehearsal Dinner Film and Engagement Film Session. The brochure says Additional Shooter, Rehearsal Dinner Video and Engagement Video Session. Pick one set. The Packages list in Notion should match it.
- [ ] Confirm the form fields in 1.4 cover what your HoneyBook form asks.

---

# PART 3: TEST ON THE PREVIEW (before anything merges)

- [ ] Submit the form on the preview with a far-off date. Expect: thanks page, a `TEST` Client and Project in Notion with `Origin` = `Test`, the brochure email within a minute, a notice to Travelle, and an Activity log row "Brochure email sent".
- [ ] Open the link from the email on a phone. Pick Binx plus one add-on. Expect: confirmation on the page, the Project shows the package, the add-on, the right total and `Proposal completed` checked, a notice to Travelle, and an Activity log row.
- [ ] Reopen the same link. Expect: her selection, not the picker.
- [ ] Change one character of the token. Expect: not found.
- [ ] Submit with a date that already has a signed project. Expect: no brochure email, a notice to Travelle that says the date is taken.
- [ ] Submit with the honeypot filled. Expect: nothing created.
- [ ] Remove `NOTION_TOKEN` on the preview and submit. Expect: the lead in the Vercel log and in Travelle's notice email.
- [ ] Picking Boujee hides the add-ons it already includes.
- [ ] Lighthouse on `/contact` and the brochure page: CLS 0, no new third-party scripts.

# PART 4: GO LIVE (not yet)

- [ ] Merge `client-system` into `main` only when Travelle says so. The plan is the parallel run that starts December 22.
- [ ] Confirm the five environment variables exist for Production.
- [ ] Submit one real test on the live site, then delete the test rows in Notion.
- [ ] From then on HoneyBook receives no new leads from the site. It only finishes the projects it already has.

---

# APPENDIX A: Brochure copy (from the HoneyBook "2027 Brochure", word for word)

WEDDING FILM PACKAGES

Packages Named After the Pets Who Run My House

Every package includes 4K filming, licensed music, your Instagram reel within 48 hours, and lifetime access in your private Luma gallery.

Select a package below (required, pick one)

**Rosie Package** · $2,400
- Your 3–5 minute cinematic film — the story of your day, edited to be watched a hundred times
- 6 hours of coverage, filmed in 4K
- Your Instagram reel, delivered within 48 hours
- Licensed music and the real sound of your day woven in
- Delivered in your private Luma gallery — yours forever

**Binx Package** · $3,200 · ***MOST BOOKED***
Everything in Rosie, plus:
- Your 5–7 minute cinematic film
- 8 hours of coverage
- Your full ceremony — every word, every vow, clean multi-camera audio
- Drone coverage of you and your venue

**Boujee Package** · $4,800
Everything in Binx, plus:
- Your 7–9 minute cinematic film
- 10 hours of coverage
- Second shooter — nothing gets missed
- Every speech and moment — toasts, first dance, shoe game, all of it
- Engagement film session before the big day
- All raw footage — every second we filmed

MAKE IT YOURS

Build on any package. Select one or more services below (optional)
- Every Speech & Moment · $500
- Full Ceremony (Rosie Package) · $350
- Engraved USB Keepsake · $100
- Additional Shooter · $500
- Raw Footage · $500
- Rehearsal Dinner Video · $750
- Engagement Video Session · $250

Venues beyond 50 miles of Little Rock add $1 per mile.

Reserve your date with a retainer — split the rest into payments, fully paid before your wedding.

Your sneak peek within 48 hours. Your full film by a guaranteed date, in writing.

---

# APPENDIX B: Notion reference

## IDs

| Database | Database ID | Data source ID |
|---|---|---|
| Clients | `42d8b73d981b81ef93d4cf163537de90` | `42d8b73d-981b-81b7-9a11-000b05912ea8` |
| Projects | `42d8b73d981b81419dbfe0ab5f39e725` | `42d8b73d-981b-819a-a688-000bed04c424` |
| Packages | `42d8b73d981b81068727cd82cf377306` | `42d8b73d-981b-8130-812f-000b1c0f1381` |
| Activity log | `42d8b73d981b815296c1eb988b1092cb` | `42d8b73d-981b-81f5-a394-000b46dd458a` |
| Templates | `42d8b73d981b81dc82d2f0a3abe78eb3` | `42d8b73d-981b-8175-8ee8-000b5f672c9f` |

## Clients properties

| Property | Type | Value the site writes |
|---|---|---|
| `Name` | title | the names field |
| `Email` | email | lowercased email |
| `Phone` | phone number | phone, if given |
| `Brand` | select | `Luma Films` |
| `Lead source` | select | one of: Website form, Referral, Instagram, Vendor, Repeat client, Email, Other, The Knot, Google, Facebook, WeddingWire, Thumbtack, Wedding Spot |

## Projects properties

| Property | Type | Value the site writes |
|---|---|---|
| `Project` | title | `{names} Wedding` |
| `Brand` | select | `Luma Films` |
| `Type` | select | `Wedding` |
| `Luma stage` | status | `Inquiry` on create. Never changed afterwards |
| `Stage date` | date | today, America/Chicago |
| `Event date` | date | the wedding date |
| `Location` | text | venue, or "Still deciding" |
| `Client` | relation to Clients | the client page |
| `Origin` | select | `Website form` in production, `Test` everywhere else |
| `Payment method` | select | `Stripe` |
| `Package` | relation to Packages | on pick: the package plus add-ons |
| `Total` | number | on pick: sum of the Notion prices |
| `Proposal completed` | checkbox | on pick: checked |
| `Next action date` | date | on pick: today |

Leave `Call booked`, `Contract signed` and `Retainer paid` alone. They are read by `isDateOpen` and the brochure states, never written by the site.

## Packages properties

`Name` (title), `Brand` (select), `Type` (select: Package, Add-on, Service), `Price` (number), `What is included` (text).

## Activity log properties

`Action` (title), `Brand` (select: `Luma Films`), `Project` (relation to Projects), `Sent by` (select: `Site function`), `Time` (date with time).

## Add-ons already included in a package

| Package | Hide these add-ons |
|---|---|
| Rosie | none |
| Binx | Full Ceremony |
| Boujee | Full Ceremony, Second or Additional Shooter, Every Speech & Moment, Engagement session, Raw Footage |

Full Ceremony is offered only with Rosie. Match on the names as they appear in the Notion Packages list at build time.

---

# APPENDIX C: What happens outside this repo

- Claude checks Notion hourly. A project with `Proposal completed` checked and no contract gets a contract drafted in PandaDoc from the pick. It waits for Travelle's approval before it is sent.
- Signing triggers a Stripe retainer invoice (33 percent, due 3 days after signing), a scheduled balance invoice (67 percent, due 30 days before the wedding), and the You're Booked email.
- Couples who do not pick get the brochure follow-up emails on a schedule until they pick or book a call.
- The text and Loom task that used to follow an inquiry is switched off.
