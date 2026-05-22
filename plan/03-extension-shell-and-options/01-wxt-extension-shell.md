# WXT Extension Shell

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 1
- Depends on: Repo Workspace

## Goal

Configure WXT with side panel, content script (chatgpt.com-scoped), background service worker, and options page entries, and a manifest with the documented permissions.

## Scope

- WXT entrypoints for side panel, content script, background, and options page.
- Manifest `host_permissions`: `["https://chatgpt.com/*", "https://api.anthropic.com/*"]`.
- Manifest `permissions`: `["storage", "sidePanel", "scripting"]`.
- Content script `matches`: `["https://chatgpt.com/*"]`.
- Extension icon click opens the side panel on the active tab.
- Fixed extension key in development.
- Dev server hot-reloads each entry independently.

## Acceptance Criteria

- `pnpm dev:extension` produces an unpacked extension loadable in Chrome.
- Side panel opens via the icon on any tab.
- Content script runs on `chatgpt.com` and not on other hosts.
- Options page is reachable from `chrome://extensions`.
