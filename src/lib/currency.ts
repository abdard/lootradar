export type CurrencyMode = "IDR" | "USD";

export interface ExchangeRateInfo {
  rate: number;
  date: string;
  isFallback: boolean;
}

export const FALLBACK_USD_IDR = 16200;
const RATE_CACHE_KEY = "lootradar_usd_idr_v1";

export async function fetchUsdToIdrRate(): Promise<ExchangeRateInfo> {
  try {
    const cached = sessionStorage.getItem(RATE_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as ExchangeRateInfo;
      if (parsed.rate > 0) return parsed;
    }
  } catch {
    // Ignore storage errors
  }

  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR");
    if (!res.ok) throw new Error("Rate fetch failed");
    const json = (await res.json()) as {
      date?: string;
      rates?: { IDR?: number };
    };
    const rate = json.rates?.IDR;
    if (typeof rate === "number" && rate > 0) {
      const info: ExchangeRateInfo = {
        rate: Math.round(rate),
        date: json.date ?? "",
        isFallback: false,
      };
      try {
        sessionStorage.setItem(RATE_CACHE_KEY, JSON.stringify(info));
      } catch {
        // Ignore storage quota
      }
      return info;
    }
  } catch {
    // Fall back gracefully if offline
  }

  return { rate: FALLBACK_USD_IDR, date: "estimasi", isFallback: true };
}

export function usdToIdr(usd: number, rate: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Math.round(usd * rate);
}

export function formatIdr(idr: number): string {
  return `Rp ${Math.round(idr).toLocaleString("id-ID")}`;
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function formatPrice(usd: number, mode: CurrencyMode, rate: number): string {
  if (usd <= 0) return "GRATIS";
  return mode === "IDR" ? formatIdr(usdToIdr(usd, rate)) : formatUsd(usd);
}

export interface PricedItem {
  salePrice: number;
  normalPrice: number;
}

export interface WishlistBudgetSummary {
  totalSaleUsd: number;
  totalNormalUsd: number;
  totalSavingsUsd: number;
  totalSaleIdr: number;
  totalSavingsIdr: number;
}

export function summarizeWishlistBudget(
  items: PricedItem[],
  rate: number
): WishlistBudgetSummary {
  const totalSaleUsd = items.reduce((sum, i) => sum + Math.max(0, i.salePrice), 0);
  const totalNormalUsd = items.reduce((sum, i) => sum + Math.max(i.salePrice, i.normalPrice), 0);
  const totalSavingsUsd = Math.max(0, totalNormalUsd - totalSaleUsd);

  return {
    totalSaleUsd: Number(totalSaleUsd.toFixed(2)),
    totalNormalUsd: Number(totalNormalUsd.toFixed(2)),
    totalSavingsUsd: Number(totalSavingsUsd.toFixed(2)),
    totalSaleIdr: usdToIdr(totalSaleUsd, rate),
    totalSavingsIdr: usdToIdr(totalSavingsUsd, rate),
  };
}
