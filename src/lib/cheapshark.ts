export interface StoreInfo {
  storeID: string;
  storeName: string;
  isActive: number;
  iconUrl: string;
}

export interface GameDeal {
  dealID: string;
  gameID: string;
  title: string;
  storeID: string;
  salePrice: number;
  normalPrice: number;
  savingsPercent: number;
  metacriticScore: number;
  steamRatingPercent: number;
  steamRatingText: string;
  dealRating: number;
  thumb: string;
}

export interface StoreOffer {
  storeID: string;
  dealID: string;
  price: number;
  retailPrice: number;
  savingsPercent: number;
}

export interface GameDetail {
  gameID: string;
  title: string;
  thumb: string;
  cheapestPriceEver: number;
  cheapestPriceDate: number;
  deals: StoreOffer[];
}

export type SortOption = "Deal Rating" | "Savings" | "Price" | "Metacritic" | "Reviews";

export interface DealQueryParams {
  title?: string;
  storeID?: string;
  upperPrice?: number;
  metacritic?: number;
  steamRating?: number;
  aaaOnly?: boolean;
  sortBy?: SortOption;
  pageNumber?: number;
  pageSize?: number;
}

const BASE_URL = "https://www.cheapshark.com/api/1.0";
const STORES_CACHE_KEY = "lootradar_stores_v1";
const GAME_DETAIL_PREFIX = "lootradar_game_v1_";

let storesMemoryCache: Map<string, StoreInfo> | null = null;
const gameMemoryCache = new Map<string, GameDetail>();

export const FEATURED_STORES: Array<{ id: string; label: string }> = [
  { id: "", label: "Semua Toko" },
  { id: "1", label: "Steam" },
  { id: "25", label: "Epic Games" },
  { id: "7", label: "GOG" },
  { id: "11", label: "Humble" },
  { id: "15", label: "Fanatical" },
];

export function getDealRedirectUrl(dealID: string): string {
  return `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(dealID)}`;
}

export function isAtHistoricalLow(salePrice: number, cheapestPriceEver: number): boolean {
  if (cheapestPriceEver <= 0) return false;
  return salePrice <= cheapestPriceEver + 0.01;
}

export async function fetchStores(): Promise<Map<string, StoreInfo>> {
  if (storesMemoryCache) return storesMemoryCache;

  try {
    const raw = sessionStorage.getItem(STORES_CACHE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as StoreInfo[];
      storesMemoryCache = new Map(list.map((s) => [s.storeID, s]));
      return storesMemoryCache;
    }
  } catch {
    // Ignore storage error
  }

  const res = await fetch(`${BASE_URL}/stores`);
  if (!res.ok) throw new Error("Gagal memuat daftar toko dari CheapShark");

  const json = (await res.json()) as Array<{
    storeID: string;
    storeName: string;
    isActive: number;
    images: { icon: string };
  }>;

  const list: StoreInfo[] = json.map((s) => ({
    storeID: s.storeID,
    storeName: s.storeName,
    isActive: s.isActive,
    iconUrl: `https://www.cheapshark.com${s.images.icon}`,
  }));

  storesMemoryCache = new Map(list.map((s) => [s.storeID, s]));
  try {
    sessionStorage.setItem(STORES_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota
  }
  return storesMemoryCache;
}

interface RawDeal {
  dealID: string;
  gameID: string;
  title: string;
  storeID: string;
  salePrice: string;
  normalPrice: string;
  savings: string;
  metacriticScore: string;
  steamRatingPercent: string;
  steamRatingText: string | null;
  dealRating: string;
  thumb: string;
}

export async function fetchDeals(params: DealQueryParams): Promise<GameDeal[]> {
  const qs = new URLSearchParams();
  qs.set("onSale", "1");
  qs.set("pageSize", String(params.pageSize ?? 24));
  qs.set("pageNumber", String(params.pageNumber ?? 0));
  qs.set("sortBy", params.sortBy ?? "Deal Rating");

  if (params.title?.trim()) qs.set("title", params.title.trim());
  if (params.storeID) qs.set("storeID", params.storeID);
  if (typeof params.upperPrice === "number") qs.set("upperPrice", String(params.upperPrice));
  if (typeof params.metacritic === "number" && params.metacritic > 0) {
    qs.set("metacritic", String(params.metacritic));
  }
  if (typeof params.steamRating === "number" && params.steamRating > 0) {
    qs.set("steamRating", String(params.steamRating));
  }
  if (params.aaaOnly) qs.set("AAA", "1");

  const res = await fetch(`${BASE_URL}/deals?${qs.toString()}`);
  if (!res.ok) {
    throw new Error("Gagal mengambil daftar diskon dari CheapShark");
  }

  const rawList = (await res.json()) as RawDeal[];
  return rawList.map((d) => ({
    dealID: d.dealID,
    gameID: d.gameID,
    title: d.title,
    storeID: d.storeID,
    salePrice: Number(d.salePrice) || 0,
    normalPrice: Number(d.normalPrice) || 0,
    savingsPercent: Math.round(Number(d.savings) || 0),
    metacriticScore: Number(d.metacriticScore) || 0,
    steamRatingPercent: Number(d.steamRatingPercent) || 0,
    steamRatingText: d.steamRatingText ?? "",
    dealRating: Number(d.dealRating) || 0,
    thumb: d.thumb,
  }));
}

export async function fetchGameDetail(gameID: string): Promise<GameDetail> {
  const cached = gameMemoryCache.get(gameID);
  if (cached) return cached;

  try {
    const raw = sessionStorage.getItem(GAME_DETAIL_PREFIX + gameID);
    if (raw) {
      const parsed = JSON.parse(raw) as GameDetail;
      gameMemoryCache.set(gameID, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage error
  }

  const res = await fetch(`${BASE_URL}/games?id=${encodeURIComponent(gameID)}`);
  if (!res.ok) {
    throw new Error("Gagal memuat detail perbandingan toko");
  }

  const json = (await res.json()) as {
    info: { title: string; thumb: string };
    cheapestPriceEver: { price: string; date: number };
    deals: Array<{
      storeID: string;
      dealID: string;
      price: string;
      retailPrice: string;
      savings: string;
    }>;
  };

  const detail: GameDetail = {
    gameID,
    title: json.info.title,
    thumb: json.info.thumb,
    cheapestPriceEver: Number(json.cheapestPriceEver.price) || 0,
    cheapestPriceDate: json.cheapestPriceEver.date || 0,
    deals: json.deals
      .map((d) => ({
        storeID: d.storeID,
        dealID: d.dealID,
        price: Number(d.price) || 0,
        retailPrice: Number(d.retailPrice) || 0,
        savingsPercent: Math.round(Number(d.savings) || 0),
      }))
      .sort((a, b) => a.price - b.price),
  };

  gameMemoryCache.set(gameID, detail);
  try {
    sessionStorage.setItem(GAME_DETAIL_PREFIX + gameID, JSON.stringify(detail));
  } catch {
    // Ignore quota
  }
  return detail;
}
