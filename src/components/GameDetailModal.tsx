import { Bookmark, Check, ExternalLink, Flame, Loader2, TrendingDown, X } from "lucide-react";
import {
  getDealRedirectUrl,
  isAtHistoricalLow,
  type GameDeal,
  type GameDetail,
  type StoreInfo,
} from "../lib/cheapshark";
import { formatPrice, type CurrencyMode } from "../lib/currency";

interface GameDetailModalProps {
  deal: GameDeal;
  detail: GameDetail | null;
  loading: boolean;
  stores: Map<string, StoreInfo>;
  currency: CurrencyMode;
  usdToIdrRate: number;
  includeTax: boolean;
  inWishlist: boolean;
  onToggleWishlist: (deal: GameDeal) => void;
  onClose: () => void;
}

function formatUnixDate(unixSeconds: number): string {
  if (!unixSeconds) return "";
  return new Date(unixSeconds * 1000).toLocaleDateString("id-ID", {
    month: "short",
    year: "numeric",
  });
}

export function GameDetailModal({
  deal,
  detail,
  loading,
  stores,
  currency,
  usdToIdrRate,
  includeTax,
  inWishlist,
  onToggleWishlist,
  onClose,
}: GameDetailModalProps) {
  const bestCurrentPrice = detail?.deals[0]?.price ?? deal.salePrice;
  const atHistLow = detail ? isAtHistoricalLow(bestCurrentPrice, detail.cheapestPriceEver) : false;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111315]/65 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl sm:rounded-2xl"
      >
        {/* Hero Banner */}
        <div className="relative h-40 w-full overflow-hidden bg-[#111315]">
          <img
            src={detail?.thumb || deal.thumb}
            alt={deal.title}
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111315] via-[#111315]/40 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-black/60 text-white hover:bg-black/80"
            aria-label="Tutup detail game"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute right-4 bottom-3 left-4">
            <h2 className="font-display text-xl font-bold text-white leading-tight">
              {deal.title}
            </h2>
            <div className="font-mono-tech mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-300">
              {deal.metacriticScore > 0 && <span>Metacritic {deal.metacriticScore}/100</span>}
              {deal.steamRatingPercent > 0 && (
                <span>
                  · Steam {deal.steamRatingPercent}% {deal.steamRatingText && `(${deal.steamRatingText})`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-[#111315]/60">
              <Loader2 className="h-4 w-4 animate-spin text-[#65A30D]" />
              Membandingkan harga lintas toko & riwayat termurah...
            </div>
          ) : (
            <>
              {/* Historical Low Detector */}
              {detail && detail.cheapestPriceEver > 0 && (
                <div
                  className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                    atHistLow
                      ? "border-[#84CC16] bg-[#ECFCCB] text-[#365314]"
                      : "border-[#111315]/12 bg-[#F7F6F2] text-[#111315]"
                  }`}
                >
                  {atHistLow ? (
                    <Flame className="mt-0.5 h-4 w-4 shrink-0 text-[#4D7C0F]" />
                  ) : (
                    <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-[#111315]/60" />
                  )}
                  <div>
                    <p className="font-bold">
                      {atHistLow
                        ? "Harga Termurah Sepanjang Masa (Historical Low)!"
                        : "Perbandingan dengan Historical Low"}
                    </p>
                    <p className="font-mono-tech mt-0.5 text-[11px] opacity-85">
                      Rekor termurah:{" "}
                      <strong>
                        {formatPrice(detail.cheapestPriceEver, currency, usdToIdrRate, includeTax)}
                      </strong>
                      {detail.cheapestPriceDate > 0 && ` (${formatUnixDate(detail.cheapestPriceDate)})`}
                    </p>
                  </div>
                </div>
              )}

              {/* Multi-Store Price Comparison Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#111315]/55">
                    Perbandingan Harga Lintas Toko ({detail?.deals.length ?? 1})
                  </h3>
                  <span className="font-mono-tech text-[11px] text-[#111315]/50">
                    Urut termurah
                  </span>
                </div>

                <div className="space-y-2">
                  {(detail?.deals.length ? detail.deals : [
                    {
                      storeID: deal.storeID,
                      dealID: deal.dealID,
                      price: deal.salePrice,
                      retailPrice: deal.normalPrice,
                      savingsPercent: deal.savingsPercent,
                    },
                  ]).map((offer, idx) => {
                    const st = stores.get(offer.storeID);
                    const isCheapest = idx === 0;
                    return (
                      <div
                        key={offer.dealID}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                          isCheapest
                            ? "border-[#65A30D] bg-[#F7FEE7]"
                            : "border-[#111315]/10 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {st?.iconUrl && (
                            <img src={st.iconUrl} alt="" className="h-5 w-5 shrink-0 rounded-xs" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-[#111315]">
                                {st?.storeName ?? `Store #${offer.storeID}`}
                              </span>
                              {isCheapest && (
                                <span className="rounded bg-[#84CC16] px-1.5 py-0.5 text-[10px] font-bold text-[#111315]">
                                  Termurah
                                </span>
                              )}
                            </div>
                            {offer.savingsPercent > 0 && (
                              <span className="font-mono-tech text-[10px] font-semibold text-[#4D7C0F]">
                                Diskon -{offer.savingsPercent}%
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="font-mono-tech text-right">
                            <span className="block text-xs font-bold text-[#111315]">
                              {formatPrice(offer.price, currency, usdToIdrRate, includeTax)}
                            </span>
                            {offer.retailPrice > offer.price && (
                              <span className="block text-[10px] text-[#111315]/50 line-through">
                                {formatPrice(offer.retailPrice, currency, usdToIdrRate, includeTax)}
                              </span>
                            )}
                          </div>

                          <a
                            href={getDealRedirectUrl(offer.dealID)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#111315] px-3 text-xs font-bold text-white hover:bg-[#27272A]"
                          >
                            Beli
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer Action */}
        <div className="sticky bottom-0 flex gap-2 border-t border-[#111315]/10 bg-white px-5 py-3">
          <button
            type="button"
            onClick={() => onToggleWishlist(deal)}
            className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors active:scale-95 ${
              inWishlist
                ? "bg-[#111315] text-[#ECFCCB]"
                : "border border-[#111315]/15 bg-[#F7F6F2] text-[#111315] hover:bg-[#EAE8E1]"
            }`}
          >
            {inWishlist ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            {inWishlist ? "Sudah di Wishlist" : "Simpan ke Wishlist"}
          </button>
        </div>
      </div>
    </div>
  );
}
