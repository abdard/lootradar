import { describe, expect, it } from "vitest";
import {
  buildSmartBundle,
  formatIdr,
  formatPrice,
  formatUsd,
  formatWishlistForWhatsApp,
  summarizeWishlistBudget,
  usdToIdr,
} from "./currency";
import { getDealRedirectUrl, isAtHistoricalLow } from "./cheapshark";

describe("LOOTRADAR currency, PPN 11%, WA export & smart bundle engine", () => {
  it("converts USD to IDR with optional PPN 11% and formats prices cleanly", () => {
    expect(usdToIdr(3, 16200)).toBe(48600);
    expect(usdToIdr(10, 16000, true)).toBe(177600); // 160,000 * 1.11
    expect(formatIdr(48600)).toBe("Rp 48.600");
    expect(formatUsd(2.99)).toBe("$2.99");
    expect(formatPrice(0, "IDR", 16200)).toBe("GRATIS");
    expect(formatPrice(5, "IDR", 16000)).toBe("Rp 80.000");
    expect(formatPrice(5, "USD", 16000)).toBe("$5.00");
  });

  it("summarizes wishlist total cost and total savings in USD & IDR", () => {
    const summary = summarizeWishlistBudget(
      [
        { salePrice: 4.99, normalPrice: 19.99 },
        { salePrice: 9.99, normalPrice: 39.99 },
      ],
      16000
    );

    expect(summary.totalSaleUsd).toBe(14.98);
    expect(summary.totalNormalUsd).toBe(59.98);
    expect(summary.totalSavingsUsd).toBe(45);
    expect(summary.totalSaleIdr).toBe(239680);
    expect(summary.totalSavingsIdr).toBe(720000);
  });

  it("formats a clean WhatsApp summary with store names and totals", () => {
    const msg = formatWishlistForWhatsApp(
      [
        {
          title: "Hades",
          salePrice: 5,
          normalPrice: 25,
          savingsPercent: 80,
          storeName: "Steam",
        },
      ],
      16000,
      false
    );

    expect(msg).toContain("1. Hades — Rp 80.000 (-80%) [Steam]");
    expect(msg).toContain("Total Budget: Rp 80.000");
    expect(msg).toContain("Total Hemat: Rp 320.000");
  });

  it("builds a Smart Bundle strictly within budget favoring highest-rated games", () => {
    const deals = [
      { gameID: "1", title: "Top Indie", salePrice: 3, normalPrice: 15, metacriticScore: 92, steamRatingPercent: 96, dealRating: 9.5 },
      { gameID: "2", title: "Expensive AAA", salePrice: 20, normalPrice: 60, metacriticScore: 95, steamRatingPercent: 95, dealRating: 9.0 },
      { gameID: "3", title: "Great RPG", salePrice: 2.5, normalPrice: 20, metacriticScore: 88, steamRatingPercent: 90, dealRating: 9.2 },
      { gameID: "4", title: "Mid Game", salePrice: 4, normalPrice: 10, metacriticScore: 60, steamRatingPercent: 65, dealRating: 6.0 },
    ];

    const bundle = buildSmartBundle(deals, 100000, 16000, false, 4);
    expect(bundle.items.map((i) => i.gameID)).toEqual(["1", "3"]);
    expect(bundle.totalIdr).toBe(88000);
    expect(bundle.remainingIdr).toBe(12000);
  });
});

describe("CheapShark helpers & Historical Low detector", () => {
  it("detects Historical Low accurately with 1-cent tolerance", () => {
    expect(isAtHistoricalLow(4.99, 4.99)).toBe(true);
    expect(isAtHistoricalLow(5.0, 4.99)).toBe(true);
    expect(isAtHistoricalLow(6.5, 4.99)).toBe(false);
    expect(isAtHistoricalLow(4.99, 0)).toBe(false);
  });

  it("encodes CheapShark official redirect URLs safely", () => {
    expect(getDealRedirectUrl("abc+123/=")).toBe(
      "https://www.cheapshark.com/redirect?dealID=abc%2B123%2F%3D"
    );
  });
});
