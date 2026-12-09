# Token Compensation Dashboard

A token compensation dashboard any web3 organization can use to display employee or team member salary and token grants year over year.

## What it does

- Shows each employee their total compensation by calendar year: fiat salary earned plus tokens vested, with a forecast for next year.
- Breaks down token grants (Hire, Bonus, Refresher, Promotion): granted, vested, distributed and unvested, with a vesting timeline.
- Values distributed tokens at the close on their distribution date, and estimates the rest at the trailing twelve-month (TTM) average price.
- Gives People Managers a team view and a 1:1 guide for each direct report.
- Switches display currency (USD, EUR, GBP, CAD) at a fixed exchange rate.

## Sample data note

The people are fictional sample data. Maya Vale and Theo Park (and Theo's manager, Dana Cole) are made up, as are their pay, ratings and grants. There is no sign-in; a switcher in the header picks which sample person you view.

The token price history is real Bitcoin (BTC-USD) daily closes from the Coinbase Exchange public candles endpoint (1-day candles, UTC day), fetched 2026-12-09, covering 2019-06-27 to 2026-11-16 (`data/token_price_history.json`). The app makes no network calls.

Grant amounts are fractional BTC, rounded to 0.0001 BTC (see `lib/model/config.ts`).

## Run locally

Requires Node.js 24.

The app is served under /tokendash, so locally open http://localhost:3000/tokendash.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # model and copy tests
npm run build    # type check and production build
```

## Configure the token label

The label defaults to BTC. It comes from one constant: edit `TOKEN_SYMBOL` (and `TOKEN_NAME`) in `lib/token.ts`, then rebuild.

## Regenerate the sample data

```bash
npm run snapshot -- --as-of 2026-11-16  # rewrite data/snapshot.json, data/csv/* and data/reference_totals.csv
```

Comp rules (grant sizes, vesting, review cycles, distribution dates) live in `lib/model/config.ts`; the sample people live in `lib/model/personas.ts`.
