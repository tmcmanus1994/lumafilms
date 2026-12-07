# Client system — open items for Travelle

Part 1 of `docs/client-system-handoff.md` is built on the `client-system`
branch. This file is the short list of things that still need **your** decision
or your accounts, with exact file locations so nothing has to be hunted for.

Nothing here has been rewritten on your behalf — handoff 1.11 says to flag, not
to invent wording, so that is what this is.

---

## 1. Copy that is no longer true (handoff 1.11)

The brochure is now **instant**, not "within one business day". Four places say
otherwise. Current wording, verbatim:

| Where | Current wording |
|---|---|
| `src/app/(site)/contact/page.tsx:10` (meta description) | "…plus your date's availability **within one business day**." |
| `src/app/(site)/contact/page.tsx:18` (step 01) | "**Within one business day** you'll have the full brochure — films, packages, pricing — and whether your date is open." |
| `src/app/(site)/contact/page.tsx:58` (note under the form) | "No spam, no pressure — just your availability and the brochure. **I reply within one business day**." |
| `src/app/(site)/contact/page.tsx:81` (reassurance strip) | "Packages from $2,400 · One Wedding Per Date · **Reply Within One Business Day**" |

Send me the wording you want and I'll drop it in. If it helps, the thing that
is now true is roughly: the brochure arrives in seconds, and *you* reply
personally within one business day — so the two claims can both survive if you
want them to, they just need separating.

**Delivery promise**, also 1.11. The brochure's last line currently reads:

> Your sneak peek within 48 hours. Your full film by a guaranteed date, in writing.

The contract now says typically 6–10 weeks and no later than 16. The handoff's
suggestion was:

> Your full film by a guaranteed **latest** date, in writing.

That line appears in `src/app/(site)/brochure/[token]/page.tsx` (bottom of the
page) and is marked with a comment. It is unchanged pending your call.

---

## 2. Prices and names that disagree (handoff 2.6)

| Item | Website says | HoneyBook brochure says |
|---|---|---|
| Every Speech & Moment | **$450** (`packages/page.tsx:73`) | **$500** |
| Second shooter | Second Shooter | Additional Shooter |
| Rehearsal dinner | Rehearsal Dinner Film | Rehearsal Dinner Video |
| Engagement | Engagement Film Session | Engagement Video Session |

Pick one set. **The Notion Packages list is now the source of truth for prices**
— the brochure page reads them live, so a change in Notion appears without a
deploy. The marketing copy on `/packages` is still hard-coded, so once you've
decided I'll align it to match Notion.

One thing worth knowing: `src/lib/notion-config.ts` maps which add-ons each
package already includes, and it matches **both** naming sets, so the brochure
hides the right add-ons whichever you choose. An add-on whose name matches
nothing stays visible on purpose — a rename in Notion can never silently hide
something a couple could have bought.

---

## 3. Wording to approve (handoff 2.5)

- **The brochure email.** Notion → Templates → "Email 1b: Instant Brochure".
  Edit it there and tick **Active** when it reads right. Until it's ticked,
  production sends a plain reply with no brochure link — so an unapproved email
  can never reach a couple. Previews always send the brochure version so it can
  be tested.
- **The confirmation a couple sees after picking.** Current draft, in
  `brochure/[token]/page.tsx`:
  > "Got it. I'll review your pick and send your contract, usually the same day. Nothing is charged today."

---

## 4. Things only you can do (handoff Part 2)

- [ ] Notion integration "Luma site" + add it to the Client System page → `NOTION_TOKEN` in Vercel
- [ ] Google app password for lumaweddingvideos@gmail.com → `GMAIL_USER`, `GMAIL_APP_PASSWORD`
- [ ] `BROCHURE_SECRET` (any long random string) and `NOTIFY_EMAIL`
- [ ] The Google Calendar 20-minute booking link. `site.schedulerUrl` is still
      pointing at HoneyBook, marked with a TODO, so the button keeps working
      until you send the replacement.

Once `NOTION_TOKEN` is set, run this first:

```bash
NOTION_TOKEN=secret_... npm run verify:notion
```

It checks every property and select-option name in `src/lib/notion-config.ts`
against your live workspace and names anything that has drifted. **I could not
run it from here** — this session's Notion access is read-limited — so the
property names come from Appendix B and are unverified against the real
workspace. That script is how we find out before a real lead hits it.

---

## 5. What I could not test

Part 3 of the handoff is all preview testing, and it needs your keys and a
Vercel preview deploy. What I verified locally:

- Build passes, 134 pages, no type errors
- `/brochure/[token]` is noindex, absent from the sitemap, and `Disallow: /brochure/` is in robots.txt
- HoneyBook is fully gone — no component, no CSS rules, no references
- The brochure token: 11 tests covering round-trip, tampering, a reused
  signature, a wrong secret, and malformed input

What I could not verify without your keys: any Notion write, either email, and
the end-to-end flow. Run through Part 3 on the preview once the variables are
in, and `npm run test:lead -- <preview-url>` posts a fake lead for you.
