/**
 * Formats a number as currency with locale formatting.
 * Abbreviates large numbers (e.g. 1.2M, 150K) for compact displays when requested or if >= 1M.
 * 
 * @param amount - The numeric amount to format.
 * @param currency - The currency code (default: "USD").
 * @param abbreviate - Whether to force abbreviation of numbers (default: true for >= 1M).
 * @returns Formatted currency string.
 */
export function formatCurrency(amount: number, currency = "USD", abbreviate = Math.abs(amount) >= 1_000_000): string {
  const absAmount = Math.abs(amount);
  let formattedNumber = "";
  let suffix = "";

  if (abbreviate) {
    if (absAmount >= 1_000_000_000) {
      formattedNumber = (amount / 1_000_000_000).toFixed(1).replace(/\.0$/, "");
      suffix = "B";
    } else if (absAmount >= 1_000_000) {
      formattedNumber = (amount / 1_000_000).toFixed(1).replace(/\.0$/, "");
      suffix = "M";
    } else if (absAmount >= 1_000) {
      formattedNumber = (amount / 1_000).toFixed(1).replace(/\.0$/, "");
      suffix = "K";
    } else {
      // For small numbers, format normally
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
      }).format(amount);
    }

    const symbolFormatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });

    const formattedSymbol = symbolFormatter.format(0).replace("0", "");
    return `${formattedSymbol}${formattedNumber}${suffix}`;
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount);
}
