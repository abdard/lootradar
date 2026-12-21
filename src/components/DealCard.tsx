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
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] transition-colors hover:border-[#84CC16]">
      <div>
        {/* Thumbnail Header */}
        <button
          type="button"
          onClick={() => onInspect(deal)}
          className="relative block h-32 w-full overflow-hidden bg-[#111315] text-left focus:outline-none"
        >
          <img
            src={deal.thumb}
            alt={deal.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

          {/* Signal Lime Discount Badge */}
          {deal.savingsPercent > 0 && (
            <span className="font-mono-tech absolute top-2.5 left-2.5 rounded-lg bg-[#84CC16] px-2 py-0.5 text-xs font-bold text-[#111315] shadow-xs">
              -{deal.savingsPercent}%
            </span>
          )}

          {/* Deal Rating / Metacritic */}
          <div className="font-mono-tech absolute top-2.5 right-2.5 flex items-center gap-1">
            {deal.metacriticScore > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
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
          </div>

          {/* Store Pill */}
          <div className="absolute right-2.5 bottom-2 left-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
              {store?.iconUrl && (
                <img src={store.iconUrl} alt="" className="h-3.5 w-3.5 rounded-xs" />
              )}
              {storeName}
            </span>
            {deal.steamRatingPercent > 0 && (
              <span className="font-mono-tech rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200">
                ★ {deal.steamRatingPercent}%
              </span>
            )}
          </div>
        </button>

        {/* Title & Pricing */}
        <div className="p-3.5">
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

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <div className="font-mono-tech">
              <span className="block text-base font-bold text-[var(--ink)]">
                {formatPrice(deal.salePrice, currency, usdToIdrRate, includeTax)}
              </span>
              {deal.normalPrice > deal.salePrice && (
                <span className="text-[11px] text-[var(--muted)] line-through">
                  {formatPrice(deal.normalPrice, currency, usdToIdrRate, includeTax)}
                </span>
              )}
            </div>

            <a
              href={getDealRedirectUrl(deal.dealID)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-[11px] font-bold text-[var(--ink)] transition-colors hover:border-[#84CC16] hover:bg-[#84CC16] hover:text-[#111315]"
              title={`Buka di ${storeName}`}
            >
              Beli
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Action Rail */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--line)] px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => onInspect(deal)}
          className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-[var(--surface-2)] px-2 text-xs font-bold text-[var(--ink)] transition-colors active:scale-95 hover:opacity-85"
        >
          <Scale className="h-3.5 w-3.5" />
          Cek Toko
        </button>
        <button
          type="button"
          onClick={() => onToggleWishlist(deal)}
          className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold transition-colors active:scale-95 ${
            inWishlist
              ? "bg-[#84CC16] text-[#111315]"
              : "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]"
          }`}
        >
          {inWishlist ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
          {inWishlist ? "Disimpan" : "Wishlist"}
        </button>
      </div>
    </article>
  );
});
