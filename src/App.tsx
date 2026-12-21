import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  Share2,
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
  fetchUsdToIdrRate,
  formatIdr,
  formatPrice,
  summarizeWishlistBudget,
  type CurrencyMode,
  type ExchangeRateInfo,
} from "./lib/currency";
import { DealCard } from "./components/DealCard";
import { GameDetailModal } from "./components/GameDetailModal";

const WISHLIST_STORAGE_KEY = "lootradar_wishlist_v1";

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

  const [queryInput, setQueryInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [preset, setPreset] = useState<QuickPresetId>("all");
  const [storeID, setStoreID] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("Deal Rating");
  const [pageNumber, setPageNumber] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [wishlist, setWishlist] = useState<GameDeal[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as GameDeal[]) : [];
    } catch {
      return [];
    }
  });
  const [showWishlistModal, setShowWishlistModal] = useState(false);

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

  // Lock background scroll & Esc close when any modal is open
  useEffect(() => {
    const anyModalOpen = Boolean(activeDeal || showWishlistModal);
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveDeal(null);
        setShowWishlistModal(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onEsc);
    };
  }, [activeDeal, showWishlistModal]);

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

    const upperPrice =
      preset === "under50k"
        ? Number((50000 / rateInfo.rate).toFixed(2))
        : preset === "under100k"
        ? Number((100000 / rateInfo.rate).toFixed(2))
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
  }, [debouncedQuery, preset, storeID, sortBy, pageNumber, rateInfo.rate, reloadTick]);

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.gameID)), [wishlist]);
  const budgetSummary = useMemo(
    () => summarizeWishlistBudget(wishlist, rateInfo.rate),
    [wishlist, rateInfo.rate]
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

  const hasFilters =
    queryInput.trim() !== "" || preset !== "all" || storeID !== "" || sortBy !== "Deal Rating";

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#111315]">
      {/* Obsidian Ink Swiss Price-Ticker Header */}
      <header className="sticky top-0 z-30 border-b border-[#111315] bg-[#111315] text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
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
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {/* Currency Switcher */}
            <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-0.5 text-xs font-bold">
              {(["IDR", "USD"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCurrency(mode)}
                  className={`min-h-8 rounded-lg px-2.5 font-mono-tech transition-colors ${
                    currency === mode
                      ? "bg-[#84CC16] text-[#111315]"
                      : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Wishlist + Budget Counter */}
            <button
              type="button"
              onClick={() => setShowWishlistModal(true)}
              className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white transition-colors active:scale-95 hover:bg-white/15"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#84CC16]" />
              <span>Wishlist ({wishlist.length})</span>
              {wishlist.length > 0 && (
                <span className="font-mono-tech hidden text-[#ECFCCB] md:inline">
                  · {formatPrice(budgetSummary.totalSaleUsd, currency, rateInfo.rate)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#111315] px-4 py-2.5 text-xs font-semibold text-[#ECFCCB] shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 space-y-5">
        {/* Compact Command & Preset Filter Bar */}
        <section className="rounded-2xl border border-[#111315]/12 bg-white p-4 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <h1 className="sr-only">LOOTRADAR — Radar Diskon Game PC</h1>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#111315]/40" />
              <input
                ref={searchInputRef}
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Cari judul game PC (mis. Elden Ring, Witcher, Hades)..."
                className="min-h-10 w-full rounded-xl border border-[#111315]/15 bg-[#F7F6F2] py-2 pr-9 pl-9 text-xs font-medium text-[#111315] placeholder:text-[#111315]/45 focus:border-[#111315] focus:bg-white focus:outline-none"
              />
              {queryInput ? (
                <button
                  type="button"
                  onClick={() => setQueryInput("")}
                  className="absolute top-2.5 right-2.5 text-[#111315]/45 hover:text-[#111315]"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="font-mono-tech pointer-events-none absolute top-2.5 right-2.5 hidden rounded border border-[#111315]/15 bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#111315]/45 sm:inline-block">
                  /
                </kbd>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPageNumber(0);
                }}
                aria-label="Urutkan promo"
                className="min-h-10 flex-1 rounded-xl border border-[#111315]/15 bg-[#F7F6F2] px-3 text-xs font-bold text-[#111315] focus:border-[#111315] focus:bg-white focus:outline-none sm:flex-none"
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
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#111315]/15 bg-white px-3 text-xs font-bold text-[#111315] hover:bg-[#F7F6F2]"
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
                      ? "border-[#111315] bg-[#111315] text-[#ECFCCB]"
                      : "border-[#111315]/12 bg-[#F7F6F2] text-[#111315]/80 hover:border-[#111315]/35"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Storefront Filter Strip */}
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
                      : "border-[#111315]/10 bg-white text-[#111315]/70 hover:bg-[#F7F6F2]"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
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
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[#111315]/15 bg-white px-4 text-xs font-bold text-[#111315] hover:bg-[#F7F6F2] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="font-mono-tech text-xs font-bold text-[#111315]/70">
                Halaman {pageNumber + 1}
              </span>
              <button
                type="button"
                disabled={deals.length < 24}
                onClick={() => {
                  setPageNumber((p) => p + 1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-[#111315]/15 bg-white px-4 text-xs font-bold text-[#111315] hover:bg-[#F7F6F2] disabled:opacity-40"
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
          inWishlist={wishlistIds.has(activeDeal.gameID)}
          onToggleWishlist={toggleWishlist}
          onClose={() => setActiveDeal(null)}
        />
      )}

      {/* Wishlist & Budget Planner Modal */}
      {showWishlistModal && (
        <div
          onClick={() => setShowWishlistModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#111315]/65 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#111315]/15 bg-white p-6 shadow-2xl space-y-4 sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111315]">
                  Wishlist & Budget ({wishlist.length})
                </h2>
                <p className="font-mono-tech text-xs text-[#111315]/60">
                  Kurs aktif: 1 USD = {formatIdr(rateInfo.rate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWishlistModal(false)}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-[#F7F6F2] text-[#111315] hover:bg-[#EAE8E1]"
                aria-label="Tutup Wishlist"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {wishlist.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#111315]/20 p-8 text-center text-xs text-[#111315]/60">
                Belum ada game di Wishlist. Klik tombol <strong>Wishlist</strong> di kartu promo untuk menghitung total budget belanjamu.
              </p>
            ) : (
              <>
                {/* Budget Summary Card */}
                <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#84CC16] bg-[#F7FEE7] p-4 font-mono-tech">
                  <div>
                    <p className="font-sans text-[11px] font-semibold text-[#365314]/75">
                      Total Estimasi Budget
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#111315]">
                      {formatPrice(budgetSummary.totalSaleUsd, currency, rateInfo.rate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-sans text-[11px] font-semibold text-[#365314]/75">
                      Total Hemat Diskon
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-[#4D7C0F]">
                      {formatPrice(budgetSummary.totalSavingsUsd, currency, rateInfo.rate)}
                    </p>
                  </div>
                </div>

                {/* Wishlist Items */}
                <div className="space-y-2">
                  {wishlist.map((item) => (
                    <div
                      key={item.gameID}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[#111315]/10 bg-[#F7F6F2] p-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.thumb}
                          alt={item.title}
                          className="h-11 w-16 shrink-0 rounded-lg object-cover bg-[#111315]"
                        />
                        <div className="min-w-0">
                          <p className="font-display truncate text-xs font-bold text-[#111315]">
                            {item.title}
                          </p>
                          <p className="font-mono-tech text-xs font-bold text-[#4D7C0F]">
                            {formatPrice(item.salePrice, currency, rateInfo.rate)}
                            {item.savingsPercent > 0 && (
                              <span className="ml-1.5 text-[10px] text-[#111315]/50">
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
                          className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-lg border border-[#111315]/12 bg-white text-[#111315]/50 hover:text-red-600"
                          aria-label={`Hapus ${item.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Share Wishlist URL */}
                <button
                  type="button"
                  onClick={shareWishlistUrl}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#111315] text-xs font-bold text-[#ECFCCB] transition-all active:scale-95 hover:bg-[#27272A]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share Link Wishlist ({wishlist.length} Game)
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
