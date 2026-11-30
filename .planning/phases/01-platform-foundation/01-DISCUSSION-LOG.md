# Phase 1: Platform Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-11-30
**Phase:** 1-Platform Foundation
**Areas discussed:** Look & feel, Signup & login flow, Domain & emails, Legal pages

---

## Look & feel

| Question | Options | Selected |
|----------|---------|----------|
| Overall style | Clean light SaaS / Dark-first / Light + dark toggle | Clean light SaaS |
| Accent color | Indigo/violet / Emerald/green / Blue / You decide | Emerald/green |
| App shell | Left sidebar / Top navigation | Left sidebar |
| Public homepage | Simple placeholder / Straight to login / Full landing page | Full landing page |
| Show pricing | Yes / No, Book a demo | No, Book a demo |
| Landing sections | Hero + how it works / Features + pricing / FAQ / Testimonials | All four (pricing slot becomes Book a demo) |
| Landing copy | Claude drafts / Owner provides | Claude drafts, owner edits |
| Logo | Make a simple one / Owner provides | Simple wordmark + icon |
| Book a demo target | Calendly / Contact form / Both | Contact form |

**Notes:** The user picked both "no public pricing" and "Features + pricing". This was read as: features section included, pricing slot replaced by the demo CTA.

---

## Signup & login flow

| Question | Options | Selected |
|----------|---------|----------|
| Email verification | Block until verified / Let in, verify before paying | Block until verified |
| First landing after login | App shell + subscribe prompt / Straight to subscribe page | App shell + subscribe prompt |
| Signup fields | Name + company / Email + password only / Name, company, website | Name + company |
| Login protection | Standard / Add 2FA | Standard |

---

## Domain & emails

| Question | Options | Selected |
|----------|---------|----------|
| Own domain? | Not yet / Yes | Yes: outlead.designkhan.com (free text) |
| Sender address | no-reply@domain / Resend test sender | no-reply@outlead.designkhan.com |
| Demo-request delivery | My Gmail / New business inbox | business@designkhan.com (free text) |
| Email look | Simple branded / Plain text | Simple branded |

---

## Legal pages

| Question | Options | Selected |
|----------|---------|----------|
| Who writes | Claude drafts / Owner provides | Claude drafts, owner reviews |
| Business name | Design Khan / Outlead / Outlead operated by Design Khan | Design Khan |
| Refund rule | Credits non-refundable / Unused credits refundable | Credits non-refundable |
| AUP bans | Spam & purchased lists / Illegal/high-risk / Impersonation / Ignoring opt-outs | All four |
| Postal address | (free text) | Placeholder for now |

---

## Claude's Discretion

- Emerald shade, typography, icons, illustrations, empty states, and schema/job-runner implementation details

## Deferred Ideas

- Public pricing page, 2FA, dark mode, real testimonials, lawyer review and real postal address
