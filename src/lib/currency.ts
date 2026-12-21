export type CurrencyMode = "IDR" | "USD";

export interface ExchangeRateInfo {
  rate: number;
  date: string;
  isFallback: boolean;
}

export const FALLBACK_USD_IDR = 16200;
export const PPN_MULTIPLIER = 1.11;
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

export function applyTaxMultiplier(amount: number, includeTax = false): number {
  return includeTax ? amount * PPN_MULTIPLIER : amount;
}

export function usdToIdr(usd: number, rate: number, includeTax = false): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return Math.round(applyTaxMultiplier(usd * rate, includeTax));
}

export function formatIdr(idr: number): string {
  return `Rp ${Math.round(idr).toLocaleString("id-ID")}`;
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function formatPrice(
  usd: number,
  mode: CurrencyMode,
  rate: number,
  includeTax = false
): string {
  if (usd <= 0) return "GRATIS";
  if (mode === "IDR") return formatIdr(usdToIdr(usd, rate, includeTax));
  return formatUsd(applyTaxMultiplier(usd, includeTax));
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
  rate: number,
  includeTax = false
): WishlistBudgetSummary {
  const rawSaleUsd = items.reduce((sum, i) => sum + Math.max(0, i.salePrice), 0);
  const rawNormalUsd = items.reduce((sum, i) => sum + Math.max(i.salePrice, i.normalPrice), 0);
  const rawSavingsUsd = Math.max(0, rawNormalUsd - rawSaleUsd);

  const totalSaleUsd = Number(applyTaxMultiplier(rawSaleUsd, includeTax).toFixed(2));
  const totalNormalUsd = Number(applyTaxMultiplier(rawNormalUsd, includeTax).toFixed(2));
  const totalSavingsUsd = Number(applyTaxMultiplier(rawSavingsUsd, includeTax).toFixed(2));

  return {
    totalSaleUsd,
    totalNormalUsd,
    totalSavingsUsd,
    totalSaleIdr: usdToIdr(rawSaleUsd, rate, includeTax),
    totalSavingsIdr: usdToIdr(rawSavingsUsd, rate, includeTax),
  };
}

export interface WhatsAppWishlistItem {
  title: string;
  salePrice: number;
  normalPrice: number;
  savingsPercent: number;
  storeName: string;
}

export function formatWishlistForWhatsApp(
  items: WhatsAppWishlistItem[],
  rate: number,
  includeTax = false
): string {
  if (items.length === 0) return "";
  const summary = summarizeWishlistBudget(items, rate, includeTax);
  const header = includeTax
    ? "🎮 Daftar Incaran Game Diskon (LOOTRADAR · Termasuk PPN 11%)"
    : "🎮 Daftar Incaran Game Diskon (LOOTRADAR)";

  const rows = items.map((item, idx) => {
    const priceText = formatPrice(item.salePrice, "IDR", rate, includeTax);
    const disc = item.savingsPercent > 0 ? ` (-${item.savingsPercent}%)` : "";
    return `${idx + 1}. ${item.title} — ${priceText}${disc} [${item.storeName}]`;
  });

  return [
    header,
    "",
    ...rows,
    "",
    `Total Budget: ${formatIdr(summary.totalSaleIdr)}`,
    `Total Hemat: ${formatIdr(summary.totalSavingsIdr)}`,
  ].join("\n");
}

export interface BundleCandidate {
  gameID: string;
  title: string;
  salePrice: number;
  normalPrice: number;
  metacriticScore: number;
  steamRatingPercent: number;
  dealRating: number;
}

export function buildSmartBundle<T extends BundleCandidate>(
  deals: T[],
  budgetIdr: number,
  rate: number,
  includeTax = false,
  maxItems = 4
): { items: T[]; totalIdr: number; remainingIdr: number } {
  if (budgetIdr <= 0 || deals.length === 0) {
    return { items: [], totalIdr: 0, remainingIdr: Math.max(0, budgetIdr) };
  }

  // Deduplicate by gameID & rank by quality + deal value
  const uniqueMap = new Map<string, T>();
  for (const d of deals) {
    const existing = uniqueMap.get(d.gameID);
    if (!existing || d.salePrice < existing.salePrice) {
      uniqueMap.set(d.gameID, d);
    }
  }

  const ranked = Array.from(uniqueMap.values())
    .filter((d) => d.salePrice > 0)
    .sort((a, b) => {
      const scoreA = a.metacriticScore * 0.5 + a.steamRatingPercent * 0.4 + a.dealRating * 3;
      const scoreB = b.metacriticScore * 0.5 + b.steamRatingPercent * 0.4 + b.dealRating * 3;
      return scoreB - scoreA;
    });

  const picked: T[] = [];
  let spentIdr = 0;

  for (const candidate of ranked) {
    if (picked.length >= maxItems) break;
    const costIdr = usdToIdr(candidate.salePrice, rate, includeTax);
    if (costIdr > 0 && spentIdr + costIdr <= budgetIdr) {
      picked.push(candidate);
      spentIdr += costIdr;
    }
  }

  return {
    items: picked,
    totalIdr: spentIdr,
    remainingIdr: Math.max(0, budgetIdr - spentIdr),
  };
}
