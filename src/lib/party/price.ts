export const MAX_PRICE = 1_000_000;

/** Reads what people type as a price: "$1,200", "1.200", "12 000" and "17,50" all work. Returns NaN for anything else. */
export function readPrice(text: string) {
  const clean = text.replace(/[\s'’\p{Sc}]/gu, "");
  if (!/^\d[\d.,]*$/.test(clean) && !/^[.,]\d+$/.test(clean)) return NaN;
  // Only one or two digits after the last separator can be cents, since three are thousands.
  const cents = /^(.*)[.,](\d{1,2})$/.exec(clean);
  const whole = (cents ? cents[1] : clean).replace(/[.,]/g, "");
  return Number(`${whole || 0}.${cents ? cents[2] : 0}`);
}
