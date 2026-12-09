# Vendor Manhour Tracker

A lightweight browser-based MVP for recording and approving a vendor's monthly time.

## Run it

Serve this folder locally (required because the app uses JavaScript modules):

```sh
python -m http.server 8000
```

Then visit `http://localhost:8000`.

No install or build step is required. The app stores its entries and contract settings in this browser's local storage. Data does not sync between devices or users yet.

## Included

- Interactive monthly (weekly breakdown) and annual (12-month comparison) charts
- Chart metric toggle for logged hours vs. estimated fee, with period totals, averages, and peak period
- Monthly time entries with pending, approved, and rejected states
- Monthly cap progress and over-cap alerting; over-cap work is logged but not automatically billed
- Proportional fee estimate from approved hours only, capped at the monthly fee
- Editable vendor name, monthly cap, and monthly fee
- CSV export for the selected month
- Responsive layout for desktop and mobile

Default terms are 16 hours and Rp 6,000,000/month. At those defaults, the estimate is Rp 375,000 per approved hour until the cap. Entries above the cap require manual billing review.

## Tests

```sh
npm test
```

## Before real multi-user use

This local-first prototype has no login, shared database, backups, or role-based access. To use it across vendor and admin accounts, connect it to a hosted database/auth service such as Supabase, configure access policies, and deploy it (for example, on Vercel). Do not treat local browser storage as the system of record for live vendor billing.
