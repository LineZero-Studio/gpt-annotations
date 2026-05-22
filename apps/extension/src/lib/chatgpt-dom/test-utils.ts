import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

interface FixturePayload {
  name: string;
  url: string;
  conversationId: string | null;
  html: string;
  messageCount: number;
}

const HERE = dirname(fileURLToPath(import.meta.url));

export function loadFixture(name: string): FixturePayload {
  const path = resolve(HERE, "__fixtures__", `${name}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as FixturePayload;
}

/**
 * Mount a fixture's HTML inside a fresh container in the current
 * document. Returns the root element along with the fixture metadata so
 * tests can drive Range/MouseEvent operations on it.
 */
export function mountFixture(name: string): {
  root: HTMLElement;
  fixture: FixturePayload;
} {
  const fixture = loadFixture(name);
  const wrapper = document.createElement("div");
  wrapper.innerHTML = fixture.html;
  document.body.appendChild(wrapper);
  return { root: wrapper, fixture };
}

export function setLocation(url: string): void {
  // happy-dom allows direct assignment; jsdom would need a wrapper. The
  // extension's vitest env is happy-dom.
  (window as unknown as { location: Location }).location = new URL(url) as unknown as Location;
}
