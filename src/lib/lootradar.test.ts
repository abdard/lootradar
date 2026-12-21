import { describe, expect, it } from "vitest";
import {
  formatIdr,
  formatPrice,
  formatUsd,
  summarizeWishlistBudget,
  usdToIdr,
} from "./currency";
import { getDealRedirectUrl, isAtHistoricalLow } from "./cheapshark";

describe("LOOTRADAR currency & budget engine", () => {
  it("converts USD to IDR and formats prices cleanly", () => {
    expect(usdToIdr(3, 16200)).toBe(48600);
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
