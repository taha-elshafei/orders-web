/**
 * Money formatting (R4) — the SINGLE spot prices turn into display strings.
 * 5500 piastres → "EGP 55.00"; the integer-piastres invariant ends here.
 */
export function formatPrice(pricePiastres: number): string {
  return `EGP ${(pricePiastres / 100).toFixed(2)}`;
}
