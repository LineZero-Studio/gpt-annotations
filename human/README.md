# Human-editable DX Files

Values in this folder are intentionally hand-editable. They are not user-configurable at runtime — they exist so that copy, layout defaults, theme variables, and the compression prompt can be tuned in one place during development.

Files:

- `copy.ts` — user-facing strings: labels, warnings, confirmations, error messages, share-preview text, options-page text.
- `ui-defaults.ts` — behaviour and layout constants: bubble dimensions, pin hit-box, animation durations, debounce timings, scroll-to-mount timeout, in-flight LLM cap.
- `theme.css` — CSS custom properties for the Shadow DOM overlay: pin colors, highlight colors, overlay z-index, motion durations.
- `compression-prompt.ts` — the constant compression system prompt and its version string. Bumping the prompt requires bumping the version.

The TypeScript files use `as const` so values flow through the rest of the codebase with literal types. Imports go directly: `import { copy } from "../../human/copy"` style — there is no human package, just a folder of plain TS/CSS.

A small validator runs at module load to catch obvious mistakes (negative durations, empty strings where text is required, prompt with no version bump). It fails fast so build/start errors are loud.

When the rest of the workspace consumes `human/`, each app/package adds an entry in its tsconfig `paths` or imports via a relative path.
