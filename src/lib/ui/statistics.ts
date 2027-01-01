import type { Language } from "./preferences";

/** Round once, at display time. Preserve every digit of large milligram totals. */
export function formatDosage(totalMillionths: bigint, language: Language, divisor = 1): string {
  const scale = BigInt(1_000_000);
  const count = BigInt(divisor);
  const rounded = (totalMillionths + count / BigInt(2)) / count;
  const formatter = new Intl.NumberFormat(language, { maximumFractionDigits: 6 });
  if (totalMillionths > 0 && rounded === BigInt(0)) return "< " + formatter.format(0.000001);
  const units = formatter.format(rounded / scale);
  const fraction = String(rounded % scale).padStart(6, "0").replace(/0+$/, "");
  const separator = formatter.formatToParts(1.1).find((part) => part.type === "decimal")?.value;
  return fraction ? units + separator + fraction : units;
}
