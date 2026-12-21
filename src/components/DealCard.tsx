import { memo } from "react";
import { Bookmark, Check, ExternalLink, Scale } from "lucide-react";
import {
  getDealRedirectUrl,
  type GameDeal,
  type StoreInfo,
} from "../lib/cheapshark";
import { formatPrice, type CurrencyMode } from "../lib/currency";

interface DealCardProps {
  deal: GameDeal;
  store: StoreInfo | undefined;
  currency: CurrencyMode;
  usdToIdrRate: number;
  includeTax: boolean;
  inWishlist: boolean;
  onInspect: (deal: GameDeal) => void;
  onToggleWishlist: (deal: GameDeal) => void;
}

export const DealCard = memo(function DealCard({
  deal,
  store,
  currency,
  usdToIdrRate,
  includeTax,
  inWishlist,
  onInspect,
  onToggleWishlist,
}: DealCardProps) {
  const storeName = store?.storeName ?? "PC Store";

  return (
    <article className="group flex flex-row overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] transition-colors hover:border-[#84CC16] sm:flex-col sm:justify-between">
      {/* Adaptive Media: Compact Left Thumbnail on Mobile (<640px), Wide Top Banner on Tablet/Desktop (sm:) */}
      <button
        type="button"
        onClick={() => onInspect(deal)}
        className="relative w-32 shrink-0 overflow-hidden bg-[#111315] text-left focus:outline-none sm:h-32 sm:w-full"
      >
        <img
          src={deal.thumb}
          alt={deal.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        {/* Signal Lime Discount Tag */}
        {deal.savingsPercent > 0 && (
          <span className="font-mono-tech absolute top-2 left-2 rounded-md bg-[#84CC16] px-1.5 py-0.5 text-[11px] font-bold text-[#111315] sm:top-2.5 sm:left-2.5 sm:rounded-lg sm:px-2 sm:text-xs">
            -{deal.savingsPercent}%
          </span>
        )}

        {/* Metacritic Badge (Desktop/Tablet top-right) */}
        {deal.metacriticScore > 0 && (
          <span
            className={`font-mono-tech absolute top-2.5 right-2.5 hidden rounded-md px-1.5 py-0.5 text-[10px] font-bold sm:inline-block ${
              deal.metacriticScore >= 80
                ? "bg-[#ECFCCB] text-[#365314]"
                : deal.metacriticScore >= 65
                ? "bg-amber-100 text-amber-900"
                : "bg-zinc-200 text-zinc-800"
            }`}
          >
            MC {deal.metacriticScore}
          </span>
        )}

        {/* Store & Steam Rating Strip */}
        <div className="absolute right-2 bottom-2 left-2 flex items-center justify-between gap-1">
          <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white sm:px-2 sm:text-[11px]">
            {store?.iconUrl && (
              <img src={store.iconUrl} alt="" className="h-3 w-3 shrink-0 rounded-xs sm:h-3.5 sm:w-3.5" />
            )}
            <span className="truncate">{storeName}</span>
          </span>
          {deal.steamRatingPercent > 0 && (
            <span className="font-mono-tech hidden rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 sm:inline-block">
              ★ {deal.steamRatingPercent}%
            </span>
          )}
        </div>
      </button>

      {/* Content & Actions */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="p-3 sm:p-3.5">
          <button
            type="button"
            onClick={() => onInspect(deal)}
            className="block w-full text-left focus:outline-none"
          >
            <h2
              className="font-display line-clamp-1 text-sm font-bold text-[var(--ink)] group-hover:text-[#65A30D]"
              title={deal.title}
            >
              {deal.title}
            </h2>
          </button>

          {/* Compact Ratings Row on Mobile */}
          <div className="font-mono-tech mt-1 flex items-center gap-1.5 text-[10px] text-[var(--muted)] sm:hidden">
            {deal.metacriticScore > 0 && <span>MC {deal.metacriticScore}</span>}
            {deal.steamRatingPercent > 0 && <span>★ {deal.steamRatingPercent}%</span>}
          </div>

          <div className="mt-1.5 flex items-baseline justify-between gap-2 sm:mt-2">
            <div className="font-mono-tech min-w-0">
              <span className="block truncate text-sm font-bold text-[var(--ink)] sm:text-base">
                {formatPrice(deal.salePrice, currency, usdToIdrRate, includeTax)}
              </span>
              {deal.normalPrice > deal.salePrice && (
                <span className="block truncate text-[10px] text-[var(--muted)] line-through sm:text-[11px]">
                  {formatPrice(deal.normalPrice, currency, usdToIdrRate, includeTax)}
                </span>
              )}
            </div>

            <a
              href={getDealRedirectUrl(deal.dealID)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-[11px] font-bold text-[var(--ink)] transition-colors hover:border-[#84CC16] hover:bg-[#84CC16] hover:text-[#111315]"
              title={`Buka di ${storeName}`}
            >
              Beli
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Bottom Action Rail */}
        <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--line)] px-3 py-2 sm:px-3.5 sm:py-2.5">
          <button
            type="button"
            onClick={() => onInspect(deal)}
            className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-[var(--surface-2)] px-2 text-[11px] font-bold text-[var(--ink)] transition-colors active:scale-95 hover:opacity-85 sm:min-h-9 sm:rounded-xl sm:text-xs"
          >
            <Scale className="h-3.5 w-3.5" />
            Cek Toko
          </button>
          <button
            type="button"
            onClick={() => onToggleWishlist(deal)}
            className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors active:scale-95 sm:min-h-9 sm:rounded-xl sm:text-xs ${
              inWishlist
                ? "bg-[#84CC16] text-[#111315]"
                : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]"
            }`}
          >
            {inWishlist ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
            {inWishlist ? "Disimpan" : "Wishlist"}
          </button>
        </div>
      </div>
    </article>
  );
});
