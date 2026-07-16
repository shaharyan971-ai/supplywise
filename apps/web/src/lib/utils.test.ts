import { describe, it, expect, vi } from "vitest";
import { cn, slugify, truncate, debounce, pick, omit, isNullish, cx } from "./utils";

describe("cn utility", () => {
  it("merges class names", () => {
    expect(cn("foo", "bar")).toBe("foo bar");
  });

  it("handles conditional classes", () => {
    expect(cn("base", false && "hidden", true && "visible")).toBe("base visible");
  });

  it("merges tailwind classes correctly", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});

describe("slugify", () => {
  it("converts strings to URL slugs", () => {
    expect(slugify("My Title")).toBe("my-title");
    expect(slugify("  Hello   World!  ")).toBe("hello-world");
    expect(slugify("Special @# Char$ String")).toBe("special-char-string");
  });
});

describe("truncate", () => {
  it("truncates long text and appends ellipsis", () => {
    expect(truncate("hello world", 8)).toBe("hello...");
    expect(truncate("hello", 10)).toBe("hello");
  });
});

describe("debounce", () => {
  it("delays calling the function", () => {
    vi.useFakeTimers();
    const func = vi.fn();
    const debounced = debounce(func, 100);

    debounced();
    debounced();
    expect(func).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(func).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("pick", () => {
  it("picks selected keys from an object", () => {
    const obj = { a: 1, b: 2, c: 3 };
    expect(pick(obj, ["a", "c"])).toEqual({ a: 1, c: 3 });
  });
});

describe("omit", () => {
  it("omits selected keys from an object", () => {
    const obj = { a: 1, b: 2, c: 3 };
    expect(omit(obj, ["b"])).toEqual({ a: 1, c: 3 });
  });
});

describe("isNullish", () => {
  it("checks for null and undefined", () => {
    expect(isNullish(null)).toBe(true);
    expect(isNullish(undefined)).toBe(true);
    expect(isNullish("")).toBe(false);
    expect(isNullish(0)).toBe(false);
    expect(isNullish(false)).toBe(false);
  });
});

describe("cx", () => {
  it("builds variants conditionally", () => {
    const base = "btn";
    const variants = {
      size: {
        sm: "btn-sm",
        lg: "btn-lg",
      },
      color: {
        primary: "btn-primary",
        secondary: "btn-secondary",
      },
    };

    expect(cx(base, variants, { size: "sm", color: "primary" })).toBe("btn btn-sm btn-primary");
    expect(cx(base, variants, { size: "lg", color: undefined })).toBe("btn btn-lg");
  });
});
