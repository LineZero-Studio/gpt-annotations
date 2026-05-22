# Options Page

## Sequence

- Epic: 03-extension-shell-and-options
- Order: 4
- Depends on: WXT Extension Shell

## Goal

Build the options page for the Anthropic API key, the Claude model selection, and debug toggles.

## Scope

- React app entrypoint for `options.html`.
- API key input that is write-only after first save (displays "set" / "not set" state, never the value).
- Model picker: default Haiku 4.5; Sonnet 4.6 offered.
- Debug toggles: verbose logging, show captured context in bubble.
- Soft warning if the entered key does not start with `sk-ant-`.
- All writes go to `chrome.storage.local`. No network calls from this page.

## Acceptance Criteria

- Saving the key updates `chrome.storage.local` and never appears in DOM after save.
- Switching the model updates `chrome.storage.local`.
- Debug toggles persist across page reloads.
- The page surface area never references network endpoints or Anthropic shapes directly.
