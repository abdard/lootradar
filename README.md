# LOOTRADAR

LOOTRADAR is a fast PC game deal radar and Rupiah budget planner powered by the [CheapShark API](https://apidocs.cheapshark.com/) and live USD-to-IDR exchange rates from the [Frankfurter API](https://frankfurter.dev/).

## Features

- **Real-Time Multi-Store Deals**: Browse live PC game discounts across Steam, Epic Games, GOG, Humble Store, and Fanatical without any backend or API key.
- **Live USD → IDR Conversion**: Automatically fetches the current ECB USD-to-IDR exchange rate and lets you switch between Rupiah (`IDR`) and `USD` in one tap.
- **Quick Budget & Quality Filters**: One-tap filters for `< Rp 50rb`, `< Rp 100rb`, `Diskon ≥ 75%`, `Game AAA`, and `Metacritic ≥ 85`, plus debounced search (`/` shortcut) and sorting.
- **Multi-Store Comparison & Historical Low Detector**: Click any game to compare prices across storefronts sorted from cheapest and immediately see whether the current sale hits the game's all-time lowest price (*Historical Low*).
- **Wishlist & Budget Planner**: Save games to `localStorage`, calculate total Rupiah budget and total discount savings, and share your wishlist via a clean `?wish=...` URL.

## Tech stack

- React 19, Vite 6, TypeScript, Tailwind CSS v4, Lucide Icons, Vitest.

## Local setup

```bash
pnpm install
pnpm dev
```

## Verification

```bash
pnpm test
pnpm build
```
