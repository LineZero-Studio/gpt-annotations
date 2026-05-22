import { randomBytes } from "node:crypto";
import { limits } from "@chatgpt-compress/api-contract";
import type { SlugGenerator } from "./types";

/**
 * Generate cmp_-prefixed slugs with a URL-safe high-entropy token.
 * 24 random bytes → 32 base64url chars (within the api-contract slug
 * length bounds).
 */
const TOKEN_BYTES = 24;

export function createSlugGenerator(): SlugGenerator {
  return {
    next: () => `${limits.publicSlugPrefix}${randomBytes(TOKEN_BYTES).toString("base64url")}`,
  };
}

/**
 * Deterministic generator for tests. Returns the supplied tokens in order.
 */
export function createFixedSlugGenerator(tokens: string[]): SlugGenerator {
  const queue = [...tokens];
  return {
    next: () => {
      const token = queue.shift();
      if (token === undefined) {
        throw new Error("createFixedSlugGenerator exhausted");
      }
      return `${limits.publicSlugPrefix}${token}`;
    },
  };
}
