# Client system — open items for Travelle

Part 1 of `docs/client-system-handoff.md` is built on the `client-system`
branch. This file is the short list of things that still need **your** decision
or your accounts, with exact file locations so nothing has to be hunted for.

Nothing here has been rewritten on your behalf — handoff 1.11 says to flag, not
to invent wording, so that is what this is.

---

## 1. Copy that is no longer true (handoff 1.11) — DONE 2026-12-08

Approved and changed: the four "within one business day" spots on `/contact`
now say the brochure arrives in seconds and Travelle replies personally within
one business day; the delivery line on the brochure and `/packages` now says
"by a guaranteed latest date".

---

## 2. Prices and names (handoff 2.6) — SETTLED

Notion and the website agree: Every Speech & Moment $450, Second Shooter,
Rehearsal Dinner Film, Engagement Film Session. Notion is the source of truth
for prices on the brochure.

---

## 3. Wording to approve (handoff 2.5)

- **The brochure email.** Notion → Templates → "Email 1b: Instant Brochure".
  Edit it there and tick **Active** when it reads right. Until it's ticked,
  production sends a plain reply with no brochure link — so an unapproved email
  can never reach a couple. Previews always send the brochure version so it can
  be tested.
- **The confirmation a couple sees after picking** — approved 2026-12-08:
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
