import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageCircle,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  FEATURED_STORES,
  fetchDeals,
  fetchGameDetail,
  fetchStores,
  getDealRedirectUrl,
  type GameDeal,
  type GameDetail,
  type SortOption,
  type StoreInfo,
} from "./lib/cheapshark";
import {
  FALLBACK_USD_IDR,
  PPN_MULTIPLIER,
  buildSmartBundle,
  fetchUsdToIdrRate,
  formatIdr,
  formatPrice,
  formatWishlistForWhatsApp,
  summarizeWishlistBudget,
  usdToIdr,
  type CurrencyMode,
  type ExchangeRateInfo,
} from "./lib/currency";
import { DealCard } from "./components/DealCard";
import { GameDetailModal } from "./components/GameDetailModal";

const WISHLIST_STORAGE_KEY = "lootradar_wishlist_v1";
const THEME_STORAGE_KEY = "lootradar_theme_v1";

interface WishlistItem extends GameDeal {
  targetPriceIdr?: number;
}

const BUNDLE_BUDGET_PRESETS = [50000, 100000, 150000, 250000, 500000];

type QuickPresetId = "all" | "under50k" | "under100k" | "bigDiscount" | "aaa" | "topRated";

const QUICK_PRESETS: Array<{ id: QuickPresetId; label: string }> = [
  { id: "all", label: "Semua Promo" },
  { id: "under50k", label: "< Rp 50rb" },
  { id: "under100k", label: "< Rp 100rb" },
  { id: "bigDiscount", label: "Diskon ≥ 75%" },
  { id: "aaa", label: "Game AAA" },
  { id: "topRated", label: "Metacritic ≥ 85" },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "Deal Rating", label: "Rekomendasi Terbaik" },
  { value: "Savings", label: "Diskon Terbesar" },
  { value: "Price", label: "Harga Termurah" },
  { value: "Metacritic", label: "Skor Metacritic" },
  { value: "Reviews", label: "Review Steam" },
];

export default function App() {
  const [stores, setStores] = useState<Map<string, StoreInfo>>(() => new Map());
  const [rateInfo, setRateInfo] = useState<ExchangeRateInfo>({
    rate: FALLBACK_USD_IDR,
    date: "",
    isFallback: true,
  });
  const [currency, setCurrency] = useState<CurrencyMode>("IDR");
  const [includeTax, setIncludeTax] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    } catch {
      return false;
    }
  });

  const [queryInput, setQueryInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [preset, setPreset] = useState<QuickPresetId>("all");
  const [storeID, setStoreID] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("Deal Rating");
  const [pageNumber, setPageNumber] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [hasMorePages, setHasMorePages] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [refreshingWishlist, setRefreshingWishlist] = useState(false);

  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as WishlistItem[]) : [];
    } catch {
      return [];
    }
  });
  const [showWishlistModal, setShowWishlistModal] = useState(false);

  const [showBundleModal, setShowBundleModal] = useState(false);
  const [bundleBudgetIdr, setBundleBudgetIdr] = useState(150000);

  const [activeDeal, setActiveDeal] = useState<GameDeal | null>(null);
  const [activeDetail, setActiveDetail] = useState<GameDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Load stores & live USD->IDR rate once
  useEffect(() => {
    let active = true;
    fetchStores()
      .then((map) => {
        if (active) setStores(map);
      })
      .catch(() => {
        // Store labels fall back gracefully
      });
    fetchUsdToIdrRate().then((info) => {
      if (active) setRateInfo(info);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounce search input (350ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
      setPageNumber(0);
    }, 350);
    return () => clearTimeout(t);
  }, [queryInput]);

  // Persist wishlist
  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // Ignore storage quota
    }
  }, [wishlist]);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync Dark Obsidian Terminal mode on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  // Lock background scroll & Esc close when any modal is open
  useEffect(() => {
    const anyModalOpen = Boolean(activeDeal || showWishlistModal || showBundleModal);
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveDeal(null);
        setShowWishlistModal(false);
        setShowBundleModal(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onEsc);
    };
  }, [activeDeal, showWishlistModal, showBundleModal]);

  // Support ?wish=gameID1,gameID2 shared Wishlist links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const wishParam = params.get("wish");
    if (!wishParam) return;
    const ids = wishParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (ids.length === 0) return;

    let active = true;
    Promise.all(ids.map((id) => fetchGameDetail(id).catch(() => null))).then((results) => {
      if (!active) return;
      const loaded: GameDeal[] = [];
      for (const detail of results) {
        if (!detail || detail.deals.length === 0) continue;
        const best = detail.deals[0];
        loaded.push({
          dealID: best.dealID,
          gameID: detail.gameID,
          title: detail.title,
          storeID: best.storeID,
          salePrice: best.price,
          normalPrice: best.retailPrice,
          savingsPercent: best.savingsPercent,
          metacriticScore: 0,
          steamRatingPercent: 0,
          steamRatingText: "",
          dealRating: 0,
          thumb: detail.thumb,
        });
      }
      if (loaded.length > 0) {
        setWishlist(loaded);
        setShowWishlistModal(true);
        setToast(`Wishlist dibagikan (${loaded.length} game) berhasil dimuat!`);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcut '/' focuses search bar
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "/") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fetch deals from CheapShark whenever filters or page change
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const taxDivisor = includeTax ? PPN_MULTIPLIER : 1;
    const upperPrice =
      preset === "under50k"
        ? Number((50000 / (rateInfo.rate * taxDivisor)).toFixed(2))
        : preset === "under100k"
        ? Number((100000 / (rateInfo.rate * taxDivisor)).toFixed(2))
        : undefined;

    const effectiveSort: SortOption =
      preset === "bigDiscount" && sortBy === "Deal Rating" ? "Savings" : sortBy;

    fetchDeals({
      title: debouncedQuery || undefined,
      storeID: storeID || undefined,
      upperPrice,
      metacritic: preset === "topRated" ? 85 : undefined,
      aaaOnly: preset === "aaa",
      sortBy: effectiveSort,
      pageNumber,
      pageSize: 24,
    })
      .then((list) => {
        if (!active) return;
        setHasMorePages(list.length >= 24);
        const filtered =
          preset === "bigDiscount" ? list.filter((d) => d.savingsPercent >= 75) : list;
        setDeals(filtered);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat promo");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, preset, storeID, sortBy, pageNumber, rateInfo.rate, includeTax, reloadTick]);

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.gameID)), [wishlist]);
  const budgetSummary = useMemo(
    () => summarizeWishlistBudget(wishlist, rateInfo.rate, includeTax),
    [wishlist, rateInfo.rate, includeTax]
  );
  const smartBundle = useMemo(
    () => buildSmartBundle(deals, bundleBudgetIdr, rateInfo.rate, includeTax, 4),
    [deals, bundleBudgetIdr, rateInfo.rate, includeTax]
  );

  const toggleWishlist = useCallback((deal: GameDeal) => {
    setWishlist((prev) => {
      const exists = prev.some((item) => item.gameID === deal.gameID);
      if (exists) {
        setToast(`${deal.title} dihapus dari Wishlist.`);
        return prev.filter((item) => item.gameID !== deal.gameID);
      }
      setToast(`${deal.title} masuk Wishlist.`);
      return [deal, ...prev];
    });
  }, []);

  const handleInspect = useCallback((deal: GameDeal) => {
    setActiveDeal(deal);
    setActiveDetail(null);
    setLoadingDetail(true);
    fetchGameDetail(deal.gameID)
      .then((detail) => setActiveDetail(detail))
      .catch(() => {
        setToast("Gagal memuat perbandingan toko lengkap.");
      })
      .finally(() => setLoadingDetail(false));
  }, []);

  async function shareWishlistUrl() {
    if (wishlist.length === 0) return;
    try {
      const url = new URL(window.location.origin + window.location.pathname);
      url.searchParams.set("wish", wishlist.map((w) => w.gameID).join(","));
      await navigator.clipboard.writeText(url.toString());
      setToast("Link Wishlist disalin! Bagikan ke temanmu.");
    } catch {
      setToast("Gagal menyalin link Wishlist.");
    }
  }

  async function copyWhatsAppWishlist() {
    if (wishlist.length === 0) return;
    const text = formatWishlistForWhatsApp(
      wishlist.map((w) => ({
        title: w.title,
        salePrice: w.salePrice,
        normalPrice: w.normalPrice,
        savingsPercent: w.savingsPercent,
        storeName: stores.get(w.storeID)?.storeName ?? "PC Store",
      })),
      rateInfo.rate,
      includeTax
    );
    try {
      await navigator.clipboard.writeText(text);
      setToast("Daftar Wishlist format WhatsApp disalin!");
    } catch {
      setToast("Gagal menyalin teks WhatsApp.");
    }
  }

  function updateWishlistTarget(gameID: string, rawValue: string) {
    const parsed = Number(rawValue.replace(/[^\d]/g, ""));
    setWishlist((prev) =>
      prev.map((item) =>
        item.gameID === gameID
          ? { ...item, targetPriceIdr: parsed > 0 ? parsed : undefined }
          : item
      )
    );
  }

  function addBundleToWishlist() {
    if (smartBundle.items.length === 0) return;
    setWishlist((prev) => {
      const existingIds = new Set(prev.map((i) => i.gameID));
      const fresh = smartBundle.items.filter((i) => !existingIds.has(i.gameID));
      return [...fresh, ...prev];
    });
    setShowBundleModal(false);
    setShowWishlistModal(true);
    setToast(`${smartBundle.items.length} game paket ditambahkan ke Wishlist!`);
  }

  async function refreshWishlistPrices() {
    if (wishlist.length === 0 || refreshingWishlist) return;
    setRefreshingWishlist(true);
    try {
      const updated = await Promise.all(
        wishlist.map(async (item) => {
          try {
            const detail = await fetchGameDetail(item.gameID);
            const best = detail.deals[0];
            if (!best) return item;
            return {
              ...item,
              dealID: best.dealID,
              storeID: best.storeID,
              salePrice: best.price,
              normalPrice: best.retailPrice,
              savingsPercent: best.savingsPercent,
            };
          } catch {
            return item;
          }
        })
      );
      setWishlist(updated);
      setToast("Harga terbaru seluruh Wishlist berhasil diperbarui!");
    } finally {
      setRefreshingWishlist(false);
    }
  }

  const hasFilters =
    queryInput.trim() !== "" || preset !== "all" || storeID !== "" || sortBy !== "Deal Rating";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] transition-colors">
      {/* Obsidian Ink Swiss Price-Ticker Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#111315] text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg" />
            <div>
              <span className="font-display block text-base font-bold tracking-tight leading-none sm:text-lg">
                LOOTRADAR
              </span>
              <span className="font-mono-tech hidden items-center gap-1.5 text-[10px] text-zinc-400 sm:flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    rateInfo.isFallback ? "bg-amber-400" : "bg-[#84CC16]"
                  }`}
                />
                1 USD = {formatIdr(rateInfo.rate)}
                {includeTax ? " · +PPN 11%" : ""}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* +PPN 11% Toggle */}
            <button
              type="button"
              onClick={() => setIncludeTax((v) => !v)}
              className={`min-h-9 rounded-xl border px-2.5 font-mono-tech text-[11px] font-bold transition-colors active:scale-95 ${
                includeTax
                  ? "border-[#84CC16] bg-[#84CC16] text-[#111315]"
                  : "border-white/15 bg-white/5 text-zinc-300 hover:text-white"
              }`}
              title="Tambahkan estimasi PPN 11% Indonesia ke semua harga"
            >
              +PPN 11%
            </button>

            {/* Currency Switcher */}
            <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-0.5 text-xs font-bold">
              {(["IDR", "USD"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCurrency(mode)}
                  className={`min-h-8 rounded-lg px-2 font-mono-tech transition-colors ${
                    currency === mode
                      ? "bg-[#84CC16] text-[#111315]"
                      : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Dark Obsidian Terminal Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-300 transition-colors hover:text-white"
              aria-label={darkMode ? "Pindah ke Light Mode" : "Pindah ke Dark Terminal Mode"}
              title={darkMode ? "Light Paper Mode" : "Dark Obsidian Terminal"}
            >
              {darkMode ? <Sun className="h-4 w-4 text-[#84CC16]" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Wishlist + Budget Counter */}
            <button
              type="button"
              onClick={() => setShowWishlistModal(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-bold text-white transition-colors active:scale-95 hover:bg-white/15 sm:px-3"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#84CC16]" />
              <span className="hidden sm:inline">Wishlist</span>
              <span className="font-mono-tech">({wishlist.length})</span>
              {wishlist.length > 0 && (
                <span className="font-mono-tech hidden text-[#ECFCCB] lg:inline">
                  · {formatPrice(budgetSummary.totalSaleUsd, currency, rateInfo.rate, false)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification (Positioned cleanly above Mobile Bottom Dock) */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#111315] px-4 py-2.5 text-xs font-semibold text-[#ECFCCB] shadow-lg sm:bottom-5">
          {toast}
        </div>
      )}

      {/* Thumb-Friendly Mobile Bottom Dock (Solid surface, 0 blur lag) */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="fixed right-3 bottom-3 left-3 z-30 flex items-center justify-around gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-xl sm:hidden"
      >
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            setTimeout(() => searchInputRef.current?.focus(), 250);
          }}
          className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold text-[var(--ink)] active:scale-95"
        >
          <Search className="h-4 w-4 text-[var(--muted)]" />
          Cari
        </button>
        <button
          type="button"
          onClick={() => setShowBundleModal(true)}
          className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#84CC16] px-2 text-xs font-bold text-[#111315] active:scale-95"
        >
          <Sparkles className="h-4 w-4" />
          Paket
        </button>
        <button
          type="button"
          onClick={() => setShowWishlistModal(true)}
          className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111315] px-2 text-xs font-bold text-[#ECFCCB] active:scale-95"
        >
          <Bookmark className="h-4 w-4 text-[#84CC16]" />
          ({wishlist.length})
        </button>
      </nav>

      <main className="mx-auto max-w-7xl px-4 pt-4 pb-24 sm:px-6 sm:py-7 space-y-4 sm:space-y-5">
        {/* Compact Command & Preset Filter Bar */}
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2">
            <h1 className="sr-only">LOOTRADAR — Radar Diskon Game PC</h1>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--muted)]" />
              <input
                ref={searchInputRef}
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Cari game PC (Elden Ring, Witcher, Hades)..."
                className="min-h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] py-2 pr-9 pl-9 text-xs font-medium text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[#84CC16] focus:outline-none"
              />
              {queryInput ? (
                <button
                  type="button"
                  onClick={() => setQueryInput("")}
                  className="absolute top-2.5 right-2.5 text-[var(--muted)] hover:text-[var(--ink)]"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="font-mono-tech pointer-events-none absolute top-2.5 right-2.5 hidden rounded border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--muted)] sm:inline-block">
                  /
                </kbd>
              )}
            </div>

            {/* Mobile Filter Drawer Toggle */}
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold sm:hidden ${
                showMobileFilters || storeID !== "" || sortBy !== "Deal Rating"
                  ? "border-[#84CC16] bg-[#84CC16] text-[#111315]"
                  : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)]"
              }`}
              aria-label="Filter toko dan urutan"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filter
            </button>

            {/* Desktop Controls */}
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setShowBundleModal(true)}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#84CC16] px-3 text-xs font-bold text-[#111315] transition-colors active:scale-95 hover:bg-[#A3E635]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Paket Budget
              </button>

              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPageNumber(0);
                }}
                aria-label="Urutkan promo"
                className="min-h-10 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--ink)] focus:border-[#84CC16] focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput("");
                    setDebouncedQuery("");
                    setPreset("all");
                    setStoreID("");
                    setSortBy("Deal Rating");
                    setPageNumber(0);
                  }}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface-2)]"
                  title="Reset filter"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Budget & Quality Presets */}
          <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
            {QUICK_PRESETS.map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPreset(item.id);
                    setPageNumber(0);
                  }}
                  className={`min-h-9 shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? "border-[#84CC16] bg-[#111315] text-[#ECFCCB] dark:bg-[#84CC16] dark:text-[#111315]"
                      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)] hover:border-[#84CC16]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Storefront & Sort Strip (Always visible on sm:, collapsible on mobile to keep deals above fold) */}
          <div className={`${showMobileFilters ? "block" : "hidden"} space-y-2.5 border-t border-[var(--line)] pt-2.5 sm:block sm:border-t-0 sm:pt-0`}>
            <div className="flex items-center gap-2 sm:hidden">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPageNumber(0);
                }}
                aria-label="Urutkan promo mobile"
                className="min-h-9 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--ink)]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput("");
                    setDebouncedQuery("");
                    setPreset("all");
                    setStoreID("");
                    setSortBy("Deal Rating");
                    setPageNumber(0);
                  }}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--line)] px-3 text-xs font-bold text-[var(--ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>

            <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
              {FEATURED_STORES.map((st) => {
                const active = storeID === st.id;
                return (
                  <button
                    key={st.id || "all"}
                    type="button"
                    onClick={() => {
                      setStoreID(st.id);
                      setPageNumber(0);
                    }}
                    className={`min-h-8 shrink-0 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[#65A30D] bg-[#ECFCCB] text-[#365314]"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Coba Lagi
            </button>
          </div>
        )}

        {/* 24-Card Paginated Deals Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-[#111315]/10 bg-white animate-pulse"
              >
                <div className="h-32 bg-[#EAE8E1]" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-4 w-3/4 rounded bg-[#EAE8E1]" />
                  <div className="h-5 w-1/2 rounded bg-[#EAE8E1]" />
                  <div className="h-9 rounded-xl bg-[#F7F6F2]" />
                </div>
              </div>
            ))}
          </div>
        ) : deals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#111315]/20 bg-white p-12 text-center text-sm text-[#111315]/60">
            Tidak ada promo game yang cocok dengan filter saat ini.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {deals.map((deal) => (
                <DealCard
                  key={deal.dealID}
                  deal={deal}
                  store={stores.get(deal.storeID)}
                  currency={currency}
                  usdToIdrRate={rateInfo.rate}
                  includeTax={includeTax}
                  inWishlist={wishlistIds.has(deal.gameID)}
                  onInspect={handleInspect}
                  onToggleWishlist={toggleWishlist}
                />
              ))}
            </div>

            {/* Clean Pagination Bar */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={pageNumber === 0}
                onClick={() => {
                  setPageNumber((p) => Math.max(0, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface-2)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="font-mono-tech text-xs font-bold text-[var(--muted)]">
                Halaman {pageNumber + 1}
              </span>
              <button
                type="button"
                disabled={!hasMorePages}
                onClick={() => {
                  setPageNumber((p) => p + 1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface-2)] disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </main>

      {/* Multi-Store Price Compare & Historical Low Modal */}
      {activeDeal && (
        <GameDetailModal
          deal={activeDeal}
          detail={activeDetail}
          loading={loadingDetail}
          stores={stores}
          currency={currency}
          usdToIdrRate={rateInfo.rate}
          includeTax={includeTax}
          inWishlist={wishlistIds.has(activeDeal.gameID)}
          onToggleWishlist={toggleWishlist}
          onClose={() => setActiveDeal(null)}
        />
      )}

      {/* Smart Bundle Builder Modal ("Punya Budget Rp X?") */}
      {showBundleModal && (
        <div
          onClick={() => setShowBundleModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#111315]/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--line)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl space-y-4 sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Smart Bundle Builder
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Masukkan budget Rupiahmu — sistem pilih paket game rating terbaik yang pas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBundleModal(false)}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--ink)]"
                aria-label="Tutup Paket Budget"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Budget Preset Chips + Custom Input */}
            <div className="space-y-2">
              <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5">
                {BUNDLE_BUDGET_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setBundleBudgetIdr(amt)}
                    className={`min-h-9 shrink-0 rounded-xl border px-3 font-mono-tech text-xs font-bold transition-colors ${
                      bundleBudgetIdr === amt
                        ? "border-[#84CC16] bg-[#84CC16] text-[#111315]"
                        : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--ink)]"
                    }`}
                  >
                    {formatIdr(amt)}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                <span className="font-mono-tech font-bold text-[var(--muted)]">Rp</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={10000}
                  step={10000}
                  value={bundleBudgetIdr}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setBundleBudgetIdr(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-transparent font-mono-tech font-bold text-[var(--ink)] focus:outline-none"
                />
              </label>
            </div>

            {smartBundle.items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-xs text-[var(--muted)]">
                Belum ada kombinasi game dari daftar promo saat ini yang muat di budget {formatIdr(bundleBudgetIdr)}. Coba naikkan budget atau ganti filter.
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  {smartBundle.items.map((g) => (
                    <div
                      key={g.gameID}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={g.thumb}
                          alt={g.title}
                          className="h-11 w-16 shrink-0 rounded-lg object-cover bg-[#111315]"
                        />
                        <div className="min-w-0">
                          <p className="font-display truncate text-xs font-bold text-[var(--ink)]">
                            {g.title}
                          </p>
                          <p className="font-mono-tech text-[11px] text-[var(--muted)]">
                            {stores.get(g.storeID)?.storeName ?? "PC Store"}
                            {g.metacriticScore > 0 ? ` · MC ${g.metacriticScore}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tech shrink-0 text-xs font-bold text-[#65A30D]">
                        {formatPrice(g.salePrice, "IDR", rateInfo.rate, includeTax)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#84CC16] bg-[#F7FEE7] px-4 py-3 font-mono-tech text-xs text-[#111315]">
                  <div>
                    <span className="block font-sans text-[11px] text-[#365314]">Total Paket ({smartBundle.items.length} Game)</span>
                    <strong className="text-base">{formatIdr(smartBundle.totalIdr)}</strong>
                  </div>
                  <div className="text-right">
                    <span className="block font-sans text-[11px] text-[#365314]">Sisa Budget</span>
                    <strong className="text-sm text-[#4D7C0F]">{formatIdr(smartBundle.remainingIdr)}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addBundleToWishlist}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#84CC16] text-xs font-bold text-[#111315] active:scale-95 hover:bg-[#A3E635]"
                >
                  <Bookmark className="h-4 w-4" />
                  Masukkan Paket ke Wishlist
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Wishlist & Budget Planner Modal */}
      {showWishlistModal && (
        <div
          onClick={() => setShowWishlistModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#111315]/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--line)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl space-y-4 sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Wishlist & Budget ({wishlist.length})
                </h2>
                <p className="font-mono-tech text-xs text-[var(--muted)]">
                  Kurs: 1 USD = {formatIdr(rateInfo.rate)}
                  {includeTax ? " (+PPN 11%)" : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {wishlist.length > 0 && (
                  <button
                    type="button"
                    disabled={refreshingWishlist}
                    onClick={refreshWishlistPrices}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-xs font-bold text-[var(--ink)] hover:border-[#84CC16] disabled:opacity-50"
                    title="Cek ulang harga terbaru semua game di Wishlist"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingWishlist ? "animate-spin" : ""}`} />
                    <span className="hidden sm:inline">Refresh Harga</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowWishlistModal(false)}
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--ink)]"
                  aria-label="Tutup Wishlist"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {wishlist.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-xs text-[var(--muted)]">
                Belum ada game di Wishlist. Klik tombol <strong>Wishlist</strong> di kartu promo untuk menghitung total budget belanjamu.
              </p>
            ) : (
              <>
                {/* Budget Summary Card */}
                <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#84CC16] bg-[#F7FEE7] p-4 font-mono-tech text-[#111315]">
                  <div>
                    <p className="font-sans text-[11px] font-semibold text-[#365314]/80">
                      Total Estimasi Budget
                    </p>
                    <p className="mt-0.5 text-lg font-bold">
                      {formatPrice(budgetSummary.totalSaleUsd, currency, rateInfo.rate, false)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-sans text-[11px] font-semibold text-[#365314]/80">
                      Total Hemat Diskon
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#4D7C0F]">
                      {formatPrice(budgetSummary.totalSavingsUsd, currency, rateInfo.rate, false)}
                    </p>
                  </div>
                </div>

                {/* Wishlist Items with Personal Target Price */}
                <div className="space-y-2.5">
                  {wishlist.map((item) => {
                    const currentIdr = usdToIdr(item.salePrice, rateInfo.rate, includeTax);
                    const hitTarget =
                      typeof item.targetPriceIdr === "number" &&
                      item.targetPriceIdr > 0 &&
                      currentIdr <= item.targetPriceIdr;

                    return (
                      <div
                        key={item.gameID}
                        className={`rounded-xl border p-3 space-y-2 ${
                          hitTarget
                            ? "border-[#84CC16] bg-[#F7FEE7]/70 dark:bg-[#1a2e05]/40"
                            : "border-[var(--line)] bg-[var(--surface-2)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={item.thumb}
                              alt={item.title}
                              className="h-11 w-16 shrink-0 rounded-lg object-cover bg-[#111315]"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-display truncate text-xs font-bold text-[var(--ink)]">
                                  {item.title}
                                </p>
                                {hitTarget && (
                                  <span className="shrink-0 rounded bg-[#84CC16] px-1.5 py-0.5 text-[9px] font-bold text-[#111315]">
                                    Masuk Target!
                                  </span>
                                )}
                              </div>
                              <p className="font-mono-tech text-xs font-bold text-[#65A30D]">
                                {formatPrice(item.salePrice, currency, rateInfo.rate, includeTax)}
                                {item.savingsPercent > 0 && (
                                  <span className="ml-1.5 text-[10px] text-[var(--muted)]">
                                    (-{item.savingsPercent}%)
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={getDealRedirectUrl(item.dealID)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#111315] px-2.5 text-[11px] font-bold text-white hover:bg-[#27272A]"
                            >
                              Beli
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => toggleWishlist(item)}
                              className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-red-500"
                              aria-label={`Hapus ${item.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Personal Target Price Input */}
                        <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--muted)]">
                            <Target className="h-3 w-3 text-[#65A30D]" />
                            Target Harga (Rp):
                          </span>
                          <input
                            type="number"
                            inputMode="numeric"
                            placeholder="mis. 75000"
                            value={item.targetPriceIdr ?? ""}
                            onChange={(e) => updateWishlistTarget(item.gameID, e.target.value)}
                            className="w-28 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-right font-mono-tech text-[11px] font-bold text-[var(--ink)] focus:border-[#84CC16] focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Export Actions: WhatsApp Copy + Share Link */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={copyWhatsAppWishlist}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#84CC16] px-3 text-xs font-bold text-[#111315] active:scale-95 hover:bg-[#A3E635]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Copy Format WA
                  </button>
                  <button
                    type="button"
                    onClick={shareWishlistUrl}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--ink)] active:scale-95"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#65A30D]" />
                    Share Link Wishlist
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
