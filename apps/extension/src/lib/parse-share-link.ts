import { limits } from "@chatgpt-compress/api-contract";

/**
 * Parse a slug from either a raw slug string (e.g. user pasted into the
 * "Session ID" field) or an extension share URL whose hash carries the
 * slug. Returns null if nothing usable is found.
 *
 * Accepted shapes:
 *   - cmp_abc123...
 *   - chrome-extension://<id>/sidepanel.html#share=cmp_abc123...
 *   - https://example.com/share/cmp_abc123...
 *
 * The slug pattern itself is whatever api-contract's `publicSlugSchema`
 * accepts; we only enforce the prefix here and defer full validation to
 * the load call, which round-trips through the schema.
 */
const SLUG_PATTERN = new RegExp(
  `${escapeRegex(limits.publicSlugPrefix)}[A-Za-z0-9_-]{${limits.publicSlugMinTokenChars},${limits.publicSlugMaxTokenChars}}`,
);

export function parseShareLink(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  // Bare slug?
  const direct = SLUG_PATTERN.exec(trimmed);
  if (direct && direct.index === 0 && direct[0] === trimmed) return direct[0];

  // Hash fragment from a share URL?
  try {
    const url = new URL(trimmed);
    const fragment = url.hash.replace(/^#/, "");
    const hashParams = new URLSearchParams(fragment);
    const slugFromHash = hashParams.get("share");
    if (slugFromHash && SLUG_PATTERN.test(slugFromHash)) {
      const m = SLUG_PATTERN.exec(slugFromHash);
      if (m && m[0] === slugFromHash) return slugFromHash;
    }
  } catch {
    // not a URL, fall through to substring scan
  }

  // Last resort: extract the first occurrence of a slug-shaped substring.
  const anywhere = SLUG_PATTERN.exec(trimmed);
  return anywhere ? anywhere[0] : null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
