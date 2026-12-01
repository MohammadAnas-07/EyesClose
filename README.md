# EyesClose

A free website that helps families in India close or claim a person's accounts after they die.

Live site: https://eyesclose.vercel.app

![EyesClose landing page at desktop width](docs/images/landing.png)

## What EyesClose is

EyesClose is a free digital cleanup kit for Indian families after a death. It helps a family close or claim the
accounts of the person who died:

- mobile numbers (Jio, Airtel, Vi, BSNL)
- bank accounts, by bank name for eight banks and in general for the rest
- UPI apps (PhonePe, Google Pay, Paytm)
- email and social accounts (Google, Facebook and others)
- provident fund, pension, insurance, loans, cards, subscriptions and a vehicle

It runs in the browser. You do not need an account.

## Who it is for

Families in India who are sorting out a family member's accounts after a death. Often this is a son, daughter,
wife or husband doing it for the first time.

It also has help for harder cases: no death certificate yet, a joint account, no nominee, a death abroad, a police
case or post-mortem, or a question about legal heirs and succession.

It is not for people outside India. The steps name Indian banks, phone companies and offices. It does not replace
a lawyer. If there is a will, a nominee question or a family disagreement, a lawyer can tell you what applies.

## How it works

1. Open [/start](https://eyesclose.vercel.app/start) and answer about ten short questions: which banks the person
   used, their mobile network, any pension or insurance. If you do not know, choose "Not sure".
2. Get a checklist grouped into "First 7 days", "Weeks 2 to 4" and "Later". Each step says who to contact.
3. Tick steps as you finish them.
4. If a step has a letter, type two names and a date. The site makes a PDF on your device for you to download and
   print. Write account and phone numbers by hand, sign it, and take it with the institution's own form.

## What you get

- A question form with about ten questions.
- A checklist built from 33 possible steps. You see only the steps that match your answers.
- Three PDF letters: a covering letter for a bank, a request letter for Vi, and a short letter that tells other
  places about the death.
- Six help pages for harder situations, at [/help](https://eyesclose.vercel.app/help):
  - If the death certificate is not ready
  - If there is no nominee
  - If the account was joint
  - If the death happened outside India
  - If police or a post-mortem are involved
  - Legal heir and succession certificates
- A data page, [/data](https://eyesclose.vercel.app/data), that says what we collect and what we do not.
- An optional waitlist on the home page, for news about new letters and guides. No emails have been sent yet.

Each checklist step shows a short action and a few points, grouped under "From the official page" and "Our
suggestion". The official text and the source link are inside "Details and source".

These numbers come from the content at the time of writing; the live site and
[docs/REVIEW_PACKET.md](docs/REVIEW_PACKET.md) are the source of truth.

## How we source it

Each checklist step, letter and help page is a versioned JSON file in [content/](content/). Each claim records:

- `source`: the official page it comes from. When we did not find one, the step says "Source needed".
- `lastChecked`: the date the source was last checked. The checklist shows it as "Source checked on".
- `verifiedBy`: the name and role of a CA or lawyer who checked it. Today it is `null` everywhere.

Steps keep the official text apart from our own advice: "From the official page" and "Our suggestion". Every item
shows "Not yet checked by a professional" until a professional has checked it.

We name weak sources openly. [docs/SOURCE_HEALTH.md](docs/SOURCE_HEALTH.md) logs what each source link returned
and what we found when we opened it again. [docs/REVIEW_PACKET.md](docs/REVIEW_PACKET.md) lists the steps whose
source covers only part of the step, and the steps with no source yet. The current counts are on the
[data page](https://eyesclose.vercel.app/data).

A first-pass student review was done on 1 December 2026. It is not a professional check.

## Privacy

- Your answers stay in your browser. They are not sent to us or collected, and they are not saved in cookies or
  browser storage. Close or refresh the page and they are gone.
- Letters are made on your device. The PDF goes straight to your downloads.
- The site uses no cookies, no analytics, and no advertising or tracking tools. It loads no scripts or fonts from
  other companies.
- The only thing we store is the optional waitlist: an email address, the time you ticked the box to agree, and
  the time the row was made. We have not sent any emails yet.
- You can leave the list at any time at [/leave](https://eyesclose.vercel.app/leave). That deletes the row.
- The site is hosted by Vercel, which receives page requests like any web host. The data page says what Vercel
  states it logs.

## Limits

- General information, not legal advice.
- Not yet checked by a professional.
- India only.
- Information can go out of date. The latest source check was on 1 December 2026
  ([docs/SOURCE_HEALTH.md](docs/SOURCE_HEALTH.md)). Each sourced step shows its own date.
- Ticks are lost when you refresh the page.

## Tech stack

- React and TypeScript, built with Vite
- Tailwind CSS v4
- Vitest and Testing Library
- pdf-lib, to make the letters in the browser
- Vercel: a static site, plus two small functions in `api/` for the waitlist (`waitlist.ts` to join, `leave.ts`
  to leave)
- Supabase Postgres, Mumbai region, for the waitlist only
- A strict Content Security Policy, set in `vercel.json`

## Run it locally

You need Node.js 22 or later. Run these from the repo root.

```sh
npm install                # install dependencies
npm run dev                # start the dev server
npm test                   # run the unit tests
npm run check              # lint, type check, tests and build
npm run build              # build the site into web/dist
npm run preview -w web     # serve the built site
npm run review-packet      # rebuild docs/REVIEW_PACKET.md from content/
npm run review-packet:pdf  # make a PDF of the review packet
npm run check-sources      # request every source link and rewrite docs/SOURCE_HEALTH.md
```

Docker and the database scripts (`npm run db:up`, `npm run db:migrate`, `npm run db:down`) are needed only for
waitlist work. For that, copy `.env.example` to `.env`. It names two variables: `DATABASE_URL` (the local
Postgres) and `DATABASE_CA_CERT` (production only).

## Project layout

```text
web/      the site: HTML pages, the React checklist and letters, tests
api/      the two Vercel functions for the waitlist
server/   waitlist code and database migrations, used by api/
content/  checklist steps, letters and help pages as JSON
scripts/  the review packet, source check and image scripts
docs/     build, database and test notes, and the review files below
```

## Where the sources and reviews live

- [docs/REVIEW_PACKET.md](docs/REVIEW_PACKET.md): every claim with its source, made from `content/`.
- [docs/ADVOCATE_LIST.md](docs/ADVOCATE_LIST.md): questions for a practising advocate, from the student review and from our own checks.
- [docs/SOURCE_HEALTH.md](docs/SOURCE_HEALTH.md): what each source link returned on the last check.
- [docs/REVIEW_RESPONSE.md](docs/REVIEW_RESPONSE.md): each student review comment and what we did with it.
- [docs/READABLE_MAP.md](docs/READABLE_MAP.md): each short checklist line next to the sentence it restates.

## Feedback and corrections

If a step is wrong or out of date, please
[open an issue](https://github.com/MohammadAnas-07/EyesClose/issues). Name the step and link the official page
that says something different.

## Licence

MIT. See [LICENSE](LICENSE).

- The MIT licence covers the code and our own writing in this repo.
- Texts quoted from official pages belong to their sources. The Host Grotesk font keeps its own licence, the SIL
  Open Font License ([web/public/fonts/host-grotesk-OFL.txt](web/public/fonts/host-grotesk-OFL.txt)), and the
  Lucide icons keep theirs ([web/public/licenses/lucide.txt](web/public/licenses/lucide.txt)).
