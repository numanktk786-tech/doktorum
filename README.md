# DOKTORUM

Home healthcare and clinic bookings for an Islamabad pilot: verified doctors (clinic, home visit or phone), home nursing, and home lab sample collection, with an operations back office.

Built with Next.js 15 (App Router, server actions), React 19, Prisma and PostgreSQL. English and Urdu (right-to-left).

## What works today

**Patients**
- Browse verified doctors by specialty, sector, mode and fee. Only doctors whose registration has been checked and is not expired are listed.
- Book in four steps: service, time, details, review. The full fee is shown before confirming, and prices are always recalculated on the server.
- Log in with a one-time SMS code. A booking started while logged out is kept through the login.
- Two people can never book the same slot: the database enforces it.
- Cancel or reschedule within the policy. Free cancellation up to 4 hours before; after that a 30% charge, with the refund worked out automatically.
- Family members, consent history, complaints, feedback and ratings.
- Lab reports appear only after a named, registered reviewer approves them.
- Every page shows an emergency notice (Rescue 1122, Edhi 115).

**Providers**
- Doctors, nurses, LHVs and phlebotomists can apply.
- An application stays hidden until an admin verifies it with a written note.

**Back office (`/admin`)**
- Roles: Admin, Dispatcher, Finance.
- Pages:
  - dashboard
  - bookings and staff assignment
  - lab pipeline and report approval
  - provider verification
  - payments (reconcile with evidence, refunds)
  - complaints
  - audit log
  - settings: service switches, fees and policy, catalogue prices, staff roles
- Finance sees money fields only.
- Each privileged action is written to the audit log.

## Run it locally

Requirements: Node 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env               # then edit it (see below)
npx prisma migrate dev             # creates the tables
SEED_SAMPLE_DATA=true npm run db:seed   # sectors + sample doctors, staff, nursing and lab catalogue
npm run dev                        # http://localhost:3000
```

Log in with any Pakistani mobile number (03XXXXXXXXX).
- With `SMS_PROVIDER="console"`, the code is printed in the terminal running the server.
- In development you can set `OTP_DEV_ECHO="true"` to show it on screen; this is ignored in production.
- To reach `/admin`, put your number in `ADMIN_PHONES` (or your email in `ADMIN_EMAILS`) before logging in.

Checks:

```bash
npm run typecheck
npm test            # business rules: slots, pricing, cancellation, status flow
npm run build
```

## Environment variables

| Name | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. |
| `AUTH_SECRET` | Long random string for hashing login codes and sessions: `openssl rand -hex 32`. |
| `ADMIN_PHONES` | Comma-separated numbers that become Admin when they log in. Admins can then give other staff roles in Settings. |
| `ADMIN_EMAILS` | Comma-separated emails that become Admin when they log in by email. |
| `ADMIN_LOGIN_KEY` | Optional, 16+ characters. Lets a number in `ADMIN_PHONES` or an email in `ADMIN_EMAILS` log in with this key instead of the code ("Admin? Use your admin key" on the login page). Useful before SMS or email is connected. Wrong keys count as wrong codes. Remove it once codes arrive. |
| `EMAIL_USER`, `EMAIL_APP_PASSWORD` | Gmail address and Google app password for email login codes. Optional: `EMAIL_FROM_NAME` (default DOKTORUM), `EMAIL_SMTP_HOST` / `EMAIL_SMTP_PORT` for another mail server. |
| `SMS_PROVIDER` | `console` (log codes), `twilio`, or `http` (a generic gateway). |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Twilio keys, from the Twilio Console. `TWILIO_FROM` is your Twilio number, an approved sender ID, or a Messaging Service SID (`MG…`). |
| `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER_ID` | Gateway settings for `http`. |
| `OTP_DEV_ECHO` | Development only. Shows the code on screen. |
| `PAYMENT_WEBHOOK_SECRET` | Secret for signed payment confirmations. The endpoint refuses all requests while it is unset or `change-me`. |

## Deploy to Vercel

1. Create a PostgreSQL database. Neon and Supabase both have free tiers; pick a region near Pakistan such as Singapore or Mumbai.
2. Import this repository in Vercel.
3. Add the environment variables above:
   - Set `DATABASE_URL` to the pooled connection string.
   - Set `SMS_PROVIDER="http"` once a gateway is contracted. Until then, codes appear in Vercel's function logs.
4. Deploy. The `vercel-build` script runs `prisma migrate deploy`, so the tables are created and kept up to date on each deploy.
5. Open the site and log in with a number from `ADMIN_PHONES`. The code appears in Vercel's **Logs** until an SMS gateway is connected. In **Admin → Hospitals**, use **Set up** to add the pilot sectors and import Saeed International Hospital. (From a terminal, `npm run db:seed` does the same for the sectors. **Never** set `SEED_SAMPLE_DATA` in production: the sample doctors are fictional.)
6. Then, in Admin:
   - verify real providers
   - add nursing and lab catalogue items and prices
   - turn services on in **Admin → Settings**

Any Node host that runs `npm run build && npm start` also works (Railway, Render, a VPS).

## Doctor and staff dashboard (`/provider`)

Verified doctors, nurses and other staff log in with **their own mobile number**, the one on their profile. They get a **My appointments** page with:
- today's appointments, the next two weeks, and anything still open from the past week
- **Mark seen**, **No-show**, **Accept visit** for their own home visits, and home-visit steps such as **On the way**
- **Days off**: patients can't book those dates. A day with existing bookings can't be taken off until operations moves them.

Steps that belong to operations or the lab (assigning staff, lab processing, releasing reports) stay in Admin.

For privacy, a number shared by more than one profile sees no appointments. The imported hospital doctors all start with the hospital's helpline, so put each doctor's own mobile in **Edit details** before they log in.

## Partner hospitals

Saeed International Hospital (G-8 and G-11 Markaz) is included as the first partner hospital: its profile, nine services and 26 doctors as published on [saeedhospital.com](https://saeedhospital.com).

**Automatic first-time setup:** on a brand-new database, the Vercel build (`prisma/bootstrap.ts`) adds the pilot sectors and imports Saeed International Hospital as a partner, with every doctor under review. It runs once only (a marker row records it), so later deploys never change your data. It never verifies a doctor or switches bookings on.

**Loading it on a new site:** log in with a number from `ADMIN_PHONES`, open **Admin → Hospitals**, and use the **Set up** card: **Add pilot sectors**, then **Import Saeed International Hospital**. No database password or terminal is needed. Both steps are safe to repeat. From a terminal you can do the same with `npm run db:seed` and `npm run db:import:saeed`.

Nothing becomes public by importing:

1. **Doctors arrive “Under review”.** The hospital site does not publish PM&DC numbers, and only gives fees and timings for a few doctors. In **Admin → Provider verification**, open **Edit details** for each doctor. Add their registration number and expiry date, fee and working hours, check the registration on the PM&DC (or NCH) website, then **Verify**. Doctors can't be verified without these details.
2. **The hospital page stays hidden** until you click **List as partner** in **Admin → Hospitals**, once the agreement is signed. That turns on `/hospitals/saeed-international-hospital`, the “Partner hospital” badge on doctor cards, the hospital filter on the doctors page, and the home page section.

Once the hospital is listed, doctors you haven't verified yet still appear on its page. They are in a separate "More doctors at this hospital" section with a **Call to book** button, no "Verified" badge, and a notice that DOKTORUM hasn't checked their registration yet. They are not in doctor search and can't be booked online until verified. Rejected doctors never appear.

Verified physiotherapists, homeopaths and psychologists appear on the hospital page with a “Call to book” button. Only doctors can be booked online.

To add another hospital, copy `prisma/partners/saeed.ts`, change the data, and add a matching `db:import:…` script.

## WhatsApp and booking confirmations

The WhatsApp number defaults to 0345 9804593. Change or clear it in **Admin → Services and settings → Contact numbers**. They are stored in the database, so changing them needs no redeploy.

- **WhatsApp number**: shows as a green "Chat on WhatsApp" button on public pages, in the footer, on Help, and as "WhatsApp us" on each booking page. The booking confirmation SMS ends with "Questions? WhatsApp 03…".
- **Helpline number**: shown as a Call link next to WhatsApp.
- **WhatsApp patient** (Admin → Bookings and Admin → Lab): opens WhatsApp on the staff member's phone or WhatsApp Web, with a confirmation message already written (booking number, service, time, address, total). Staff press Send.

These are click-to-chat links (`wa.me`) and need no API keys. Sending WhatsApp messages automatically, without a person pressing Send, needs the WhatsApp Business API (for example through Twilio) with templates approved by Meta.

Staff will find a plain-language guide at **Admin → How to use**.

## Email login

The login page offers **Mobile** or **Email**. Both send a 6-digit code that expires in 5 minutes.

- Email accounts are separate from mobile accounts. A new email user also gives a mobile number for booking updates. That number is **not verified**, so it never links them to a doctor profile or grants admin rights.
- Admin by email comes only from `ADMIN_EMAILS`. Doctors can log in by email once an admin adds their email to their profile (**Admin → Providers → Edit**).
- People who log in by email get booking updates by email as well as SMS.

**Setting up Gmail:**
1. On the Gmail account, turn on **2-Step Verification** (myaccount.google.com → Security).
2. Open **myaccount.google.com/apppasswords**, create an app password named DOKTORUM, and copy the 16 characters.
3. In Vercel, add `EMAIL_USER` (the Gmail address) and `EMAIL_APP_PASSWORD` (the 16 characters), then redeploy.
4. Use **Admin → Services and settings → Send me a test email**.

Gmail sends up to about 500 emails a day. Ask people to check their spam folder the first time.

## Connecting real services

**SMS with Twilio:** set `SMS_PROVIDER="twilio"` and the three `TWILIO_` variables in Vercel, redeploy, then use **Admin → Services and settings → Send me a test SMS**. If sending fails, patients see "We could not send the code", and the exact Twilio error goes to the logs and the admin test button. Twilio needs Pakistan enabled under *Messaging → Settings → Geo permissions*. A trial account only sends to numbers you have verified in Twilio.

**Other SMS gateways:** `SMS_PROVIDER="http"` posts `{ to, from, text }` with a Bearer key. Adjust `sendHttp()` in `lib/sms.ts` to match the provider's API.

**Payments:** cash and bank transfer are confirmed by Finance in **Admin → Payments**, with a receipt or transaction reference. For JazzCash, Easypaisa or a gateway, have its callback (or a small adapter) POST to `/api/payments/confirm`:

```json
{ "ref": "DK-000123", "amount": 4300, "method": "JAZZCASH", "paymentRef": "T123" }
```

Add the header `x-signature`, set to the hex HMAC-SHA256 of the raw body using `PAYMENT_WEBHOOK_SECRET`. The endpoint checks that the amount and method match the booking. Nothing else can mark a booking paid.

## Not built yet

- File uploads for provider documents and lab report PDFs: needs object storage such as S3, R2 or Supabase Storage. Reports are entered as text by the approving reviewer for now.
- Live SMS and payment gateway contracts (adapters are in place, see above).
- Provider-facing dashboard (staff currently work through `/admin`).
- Mobile apps, video consultations and e-prescriptions (Phase 2 in the SRS).
- Rate limiting at the edge. Login codes are already limited per number; put the site behind Vercel's or Cloudflare's protection too.

## Project layout

```
app/                pages, server actions (app/actions.ts, app/admin/actions.ts), API routes
app/admin/          back office
components/         shared UI
lib/rules.ts        pure business rules (pricing, slots, cancellation, status flow), unit tested
lib/auth.ts         OTP login, sessions, role checks
lib/i18n.ts         English and Urdu text
prisma/             schema, migrations, seed
tests/              unit tests
```
