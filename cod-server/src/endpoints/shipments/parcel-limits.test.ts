/**
 * Carrier payload limits — the rules, including the ones that must NOT fire.
 *
 * Pure functions, so every boundary is stated directly. The wiring — that a
 * handoff refuses an over-ceiling order before calling the carrier, single
 * and bulk alike — is asserted in the handoff tests.
 */

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { exceedsAmountCeiling, buildProductDescription, sumParcelWeight } from "./parcel-limits";
import { YALIDINE_CAPABILITIES } from "@/carriers/yalidine/adapter";
import { ZR_CAPABILITIES } from "@/carriers/zr_express/adapter";

// ─── Amount ceiling ───────────────────────────────────────────────────────────

describe("exceedsAmountCeiling", () => {
  const yalidine = YALIDINE_CAPABILITIES.limits;

  it("allows an ordinary order", () => {
    expect(exceedsAmountCeiling(9_600, yalidine)).toBe(false);
  });

  it("allows exactly the documented maximum", () => {
    // Yalidine documents 0–150000 inclusive.
    expect(exceedsAmountCeiling(150_000, yalidine)).toBe(false);
  });

  it("rejects one dinar over", () => {
    expect(exceedsAmountCeiling(150_001, yalidine)).toBe(true);
  });

  it("never rejects for a carrier with no ceiling", () => {
    expect(exceedsAmountCeiling(10_000_000, ZR_CAPABILITIES.limits)).toBe(false);
  });

  it("allows zero", () => {
    expect(exceedsAmountCeiling(0, yalidine)).toBe(false);
  });
});

// ─── Product description ──────────────────────────────────────────────────────

describe("buildProductDescription", () => {
  const jacket = { productName: "Leather jacket ZARA", variantLabel: "Noir / L", quantity: 1 };

  it("gives each line's product, colour and size, without the order number", () => {
    expect(buildProductDescription([jacket], "ORD-20261214-6529", 255)).toBe("Leather jacket ZARA — Noir / L");
  });

  it("joins several lines and shows a quantity above one", () => {
    const camel = { productName: "Leather jacket ZARA", variantLabel: "Camel / S", quantity: 2 };
    expect(buildProductDescription([jacket, camel], "ORD-1", 255)).toBe("Leather jacket ZARA — Noir / L + 2× Leather jacket ZARA — Camel / S");
  });

  it("gives the name alone when the line has no variant", () => {
    expect(buildProductDescription([{ productName: "Mug", variantLabel: null, quantity: 1 }], "ORD-1", 255)).toBe("Mug");
  });

  it("collapses identical lines and drops empty ones", () => {
    expect(buildProductDescription([jacket, jacket, { productName: "", variantLabel: null }], "ORD-1", 255)).toBe("Leather jacket ZARA — Noir / L");
  });

  it("returns the order number when there is nothing to describe", () => {
    expect(buildProductDescription([], "ORD-1", 255)).toBe("ORD-1");
  });

  it("stays within the carrier's limit", () => {
    const lines = Array.from({ length: 20 }, (_, i) => ({ productName: `Product Number ${i}`, variantLabel: "Rouge / XL" }));
    const result = buildProductDescription(lines, "ORD-1", 120);
    expect(result.length).toBeLessThanOrEqual(120);
    expect(result.endsWith("…")).toBe(true);
  });
});

// ─── Parcel weight ────────────────────────────────────────────────────────────

describe("sumParcelWeight", () => {
  it("sums weight across lines and quantities", () => {
    const weights = new Map([["v1", 0.5], ["v2", 2]]);
    expect(
      sumParcelWeight(
        [
          { variantId: "v1", quantity: 2 },
          { variantId: "v2", quantity: 1 },
        ],
        weights,
      ),
    ).toBe(3);
  });

  it("returns undefined when nothing has a weight", () => {
    // An unweighed parcel sends no weight — guessing would be worse.
    expect(
      sumParcelWeight([{ variantId: "v1", quantity: 1 }], new Map()),
    ).toBeUndefined();
  });

  it("returns undefined for lines with no variant at all", () => {
    expect(
      sumParcelWeight([{ variantId: null, quantity: 3 }], new Map()),
    ).toBeUndefined();
  });

  it("counts the known lines and skips the unknown ones", () => {
    const weights = new Map<string, number | null>([["v1", 1.5], ["v2", null]]);
    expect(
      sumParcelWeight(
        [
          { variantId: "v1", quantity: 2 },
          { variantId: "v2", quantity: 5 },
        ],
        weights,
      ),
    ).toBe(3);
  });

  it("rounds away floating-point noise", () => {
    // 0.1 × 3 is 0.30000000000000004 in binary floating point.
    const weights = new Map([["v1", 0.1]]);
    expect(sumParcelWeight([{ variantId: "v1", quantity: 3 }], weights)).toBe(0.3);
  });

  it("treats a zero weight as known, not missing", () => {
    const weights = new Map([["v1", 0]]);
    expect(sumParcelWeight([{ variantId: "v1", quantity: 2 }], weights)).toBe(0);
  });

  it("never returns a negative total for non-negative weights", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            variantId: fc.constantFrom("v1", "v2", "v3"),
            quantity: fc.integer({ min: 1, max: 20 }),
          }),
          { maxLength: 10 },
        ),
        (lines) => {
          const weights = new Map([["v1", 0.5], ["v2", 1], ["v3", 0]]);
          const total = sumParcelWeight(lines, weights);
          if (total !== undefined) expect(total).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
});
