import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Re-export clsx and twMerge directly as requested
export { clsx, type ClassValue } from "clsx";
export { twMerge } from "tailwind-merge";

/**
 * Conditionally joins class names and resolves conflicting Tailwind CSS utility classes.
 * Later classes override conflicting earlier ones.
 * 
 * @param inputs - Array of class names or conditional class name structures.
 * @returns Merged class names string.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formats a number as currency with locale formatting.
 * Abbreviates large numbers (e.g. 1.2M, 150K) for compact displays.
 * 
 * @param amount - The numeric amount to format.
 * @param currency - The currency code (default: "USD").
 * @param abbreviate - Whether to force abbreviation of numbers (default: true for >= 1M).
 * @returns Formatted currency string.
 */
export function formatCurrency(
  amount: number,
  currency = "USD",
  abbreviate = Math.abs(amount) >= 1_000_000
): string {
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

/**
 * Converts a string into a URL-safe lowercase slug.
 * 
 * @param str - The input string.
 * @returns URL-safe slug.
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "") // remove non-word chars
    .replace(/[\s_-]+/g, "-") // replace spaces/hyphens with a single hyphen
    .replace(/^-+|-+$/g, ""); // remove leading/trailing hyphens
}

/**
 * Truncates a string to a maximum length and appends an ellipsis if it exceeds the limit.
 * 
 * @param str - The input string.
 * @param maxLength - Maximum length including the ellipsis.
 * @returns Truncated string.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, Math.max(0, maxLength - 3)) + "...";
}

/**
 * Creates a debounced function that delays invoking the provided function
 * until after delayMs milliseconds have elapsed since the last time it was invoked.
 * Useful for search inputs and window resize handlers.
 * 
 * @param fn - The function to debounce.
 * @param delayMs - The delay in milliseconds.
 * @returns Debounced function.
 */
export function debounce<Args extends unknown[], R>(
  fn: (...args: Args) => R,
  delayMs: number
): (...args: Args) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  return (...args: Args) => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
    }, delayMs);
  };
}

/**
 * Copies the specified text to the system clipboard.
 * 
 * @param text - The text to copy.
 * @returns Promise resolving to a boolean representing success.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === "undefined" || !navigator.clipboard) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Retrieves the value of a query parameter from the current URL.
 * 
 * @param key - The parameter key.
 * @returns The parameter value or null if not found or running on server.
 */
export function getQueryParam(key: string): string | null {
  if (typeof window === "undefined") return null;
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(key);
}

/**
 * Creates a new object composed of the picked object properties.
 * 
 * @param obj - The source object.
 * @param keys - The keys to pick.
 * @returns Object containing only the picked keys.
 */
export function pick<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[]
): Pick<T, K> {
  const result = {} as Pick<T, K>;
  for (const key of keys) {
    if (key in obj) {
      result[key] = obj[key];
    }
  }
  return result;
}

/**
 * Creates a new object excluding the specified properties.
 * 
 * @param obj - The source object.
 * @param keys - The keys to omit.
 * @returns Object without the omitted keys.
 */
export function omit<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  keys: K[]
): Omit<T, K> {
  const result = { ...obj };
  for (const key of keys) {
    delete result[key];
  }
  return result as Omit<T, K>;
}

/**
 * Determines whether a value is null or undefined.
 * 
 * @param val - The value to check.
 * @returns True if value is null or undefined, false otherwise.
 */
export function isNullish(val: unknown): val is null | undefined {
  return val === null || val === undefined;
}

/**
 * Variant-based class builder for component APIs.
 * Combines base classes with conditional variant classes based on props.
 * 
 * @param base - The base classes that apply to all variants.
 * @param variants - An object mapping variant names and values to class names.
 * @param props - Active variant options from component props.
 * @returns The merged class list.
 */
export function cx(
  base: string,
  variants: Record<string, Record<string, string>>,
  props: Record<string, string | undefined>
): string {
  const activeClasses = [base];
  for (const [key, value] of Object.entries(props)) {
    if (value && variants[key] && variants[key][value]) {
      activeClasses.push(variants[key][value]);
    }
  }
  return cn(activeClasses.filter(Boolean));
}
