# MyBank — Internet Banking Simulation

[![CI](https://github.com/Isko2003/internet-banking/actions/workflows/ci.yml/badge.svg)](https://github.com/Isko2003/internet-banking/actions/workflows/ci.yml)

A full-stack retail banking portal built with Angular and NestJS.

> **This is a learning project, not a real bank.** No real money, cards or financial
> integrations are involved. Do not enter real personal or payment data.

**Live demo:** https://internet-banking-b.vercel.app

## Features

- Registration and login with optional two-factor authentication
- Accounts in AZN, USD and EUR, with CSV statements and demo balance top-up
- Debit, credit and virtual cards with blocking and daily limits
- Transfers between own accounts and to other users, with exchange rates
- Service payments, transfer templates and transaction history with filters
- Analytics, notifications, profile and settings (dark theme, hidden balances,
  idle logout, password change)

## Security and money handling

- Money is calculated with Prisma `Decimal` inside database transactions
- Idempotency keys protect transfers, payments and top-ups from double execution
- Refresh tokens are stored hashed, rotated on use and revoked on reuse
- Failed password attempts lock the login temporarily
- Per-user limits are enforced with row locks, safe under parallel requests
- Fees, exchange rates and ownership are always decided by the server

### Known limitations

- One-time codes are not sent by SMS or email. The public demo shows them in the UI
- Tokens are kept in `localStorage`, not in `httpOnly` cookies
- After a password change, other devices keep access until their access token expires
- Old idempotency keys are not cleaned up yet

## Tech stack

| Part     | Technology                                                       |
| -------- | ---------------------------------------------------------------- |
| Frontend | Angular 22 (standalone, signals), Tailwind CSS 4, Chart.js, RxJS |
| Backend  | NestJS 11, Prisma 7, PostgreSQL                                  |
| Tests    | Vitest (frontend), Jest (backend)                                |
| Delivery | GitHub Actions, Vercel, Neon                                     |

## Project structure

```
apps/
  frontend/   Angular single-page application
  backend/    NestJS REST API and Prisma schema
```

The repository uses npm workspaces.

## Local setup

Requirements: Node.js 22.22.3+ or 24.15+, and PostgreSQL.

```bash
git clone https://github.com/Isko2003/internet-banking.git
cd internet-banking
npm install
```

Copy `apps/backend/.env.example` to `apps/backend/.env` and fill in the values.

Prepare the database:

```bash
cd apps/backend
npx prisma migrate deploy
npx prisma db seed
cd ../..
```

The seed adds the payment providers.

Start each application in its own terminal, from the repository root:

```bash
npm run dev:backend    # http://localhost:3000
npm run dev:frontend   # http://localhost:4200
```

### Environment variables

| Variable                 | Required | Description                                |
| ------------------------ | -------- | ------------------------------------------ |
| `DATABASE_URL`           | yes      | PostgreSQL connection string               |
| `JWT_SECRET`             | yes      | Secret for access tokens                   |
| `JWT_REFRESH_SECRET`     | yes      | Secret for refresh tokens                  |
| `JWT_EXPIRES_IN`         | yes      | Access token lifetime, for example `15m`   |
| `JWT_REFRESH_EXPIRES_IN` | yes      | Refresh token lifetime, for example `7d`   |
| `FRONTEND_URL`           | no       | Allowed CORS origin                        |
| `OTP_DELIVERY`           | no       | `log` for local use, `demo` to show codes  |
| `DEMO_TOP_UP`            | no       | `enabled` turns on the demo balance top-up |

## Checks

```bash
npm test
npm run lint --workspace=apps/frontend
npm run lint --workspace=apps/backend
npm run build
```

CI runs lint, tests and build for every pull request.

## Deployment

The frontend and the backend are two Vercel projects, deployed on merge to `main`.
The production backend build applies pending Prisma migrations to the database.

## Author

[Ismayil Ismayilov](https://github.com/Isko2003)
