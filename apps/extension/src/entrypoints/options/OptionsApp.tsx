import { useCallback, useEffect, useState } from "react";
import { copy } from "../../../../../human/copy";
import {
  DEFAULT_DEBUG,
  DEFAULT_MODEL,
  DEFAULT_PROVIDER_PREFERENCE,
  MODELS,
  API_KEY_PREFIX,
  type DebugToggles,
  type ModelId,
  type ProviderPreference,
  clearApiKey,
  hasApiKey,
  isAcceptableApiKey,
  isModelId,
  isProviderPreference,
  readDebug,
  readModel,
  readProviderPreference,
  saveApiKey,
  saveDebug,
  saveModel,
  saveProviderPreference,
} from "../../storage/options";
import {
  DEFAULT_API_BASE_URL,
  isLikelyValidBaseUrl,
  readApiBaseUrl,
  saveApiBaseUrl,
} from "../../storage/api-config";
import { builtinAvailability } from "../../background/builtin-llm-client";

type BuiltinStatus = Awaited<ReturnType<typeof builtinAvailability>>;

export function OptionsApp() {
  const [loaded, setLoaded] = useState(false);
  const [keySet, setKeySet] = useState(false);
  const [revealKeyField, setRevealKeyField] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL);
  const [debug, setDebug] = useState<DebugToggles>(DEFAULT_DEBUG);
  const [provider, setProvider] = useState<ProviderPreference>(
    DEFAULT_PROVIDER_PREFERENCE,
  );
  const [builtinStatus, setBuiltinStatus] = useState<BuiltinStatus>("no-api");
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_API_BASE_URL);
  const [apiBaseUrlInput, setApiBaseUrlInput] = useState<string>("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [
        keyPresent,
        currentModel,
        currentDebug,
        currentProvider,
        currentBuiltinStatus,
        currentBaseUrl,
      ] = await Promise.all([
        hasApiKey(),
        readModel(),
        readDebug(),
        readProviderPreference(),
        builtinAvailability(),
        readApiBaseUrl(),
      ]);
      if (cancelled) return;
      setKeySet(keyPresent);
      setRevealKeyField(!keyPresent);
      setModel(currentModel);
      setDebug(currentDebug);
      setProvider(currentProvider);
      setBuiltinStatus(currentBuiltinStatus);
      setApiBaseUrl(currentBaseUrl);
      setApiBaseUrlInput(currentBaseUrl);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSaveApiBaseUrl = useCallback(async () => {
    const trimmed = apiBaseUrlInput.trim();
    if (trimmed.length > 0 && !isLikelyValidBaseUrl(trimmed)) {
      setStatus("Base URL must be a valid http(s) URL.");
      return;
    }
    await saveApiBaseUrl(trimmed);
    const next = trimmed.length > 0 ? trimmed.replace(/\/$/, "") : DEFAULT_API_BASE_URL;
    setApiBaseUrl(next);
    setApiBaseUrlInput(next);
    setStatus("Share backend URL updated.");
  }, [apiBaseUrlInput]);

  const onResetApiBaseUrl = useCallback(async () => {
    await saveApiBaseUrl("");
    setApiBaseUrl(DEFAULT_API_BASE_URL);
    setApiBaseUrlInput(DEFAULT_API_BASE_URL);
    setStatus("Share backend URL reset to default.");
  }, []);

  const onProviderChange = useCallback(async (next: string) => {
    if (!isProviderPreference(next)) return;
    setProvider(next);
    await saveProviderPreference(next);
    setStatus("Provider preference updated.");
  }, []);

  const onSaveKey = useCallback(async () => {
    const trimmed = keyInput.trim();
    if (trimmed.length === 0) return;
    await saveApiKey(trimmed);
    setKeyInput("");
    setKeySet(true);
    setRevealKeyField(false);
    setStatus("Key saved.");
  }, [keyInput]);

  const onReplaceKey = useCallback(() => {
    setRevealKeyField(true);
    setStatus(null);
  }, []);

  const onClearKey = useCallback(async () => {
    await clearApiKey();
    setKeySet(false);
    setRevealKeyField(true);
    setStatus("Key cleared.");
  }, []);

  const onModelChange = useCallback(async (next: string) => {
    if (!isModelId(next)) return;
    setModel(next);
    await saveModel(next);
    setStatus("Model updated.");
  }, []);

  const onDebugChange = useCallback(
    async (key: keyof DebugToggles, next: boolean) => {
      const updated = { ...debug, [key]: next };
      setDebug(updated);
      await saveDebug(updated);
    },
    [debug],
  );

  if (!loaded) {
    return <main className="options options--loading" aria-busy="true" />;
  }

  const keyShapeWarning =
    revealKeyField && keyInput.length > 0 && !isAcceptableApiKey(keyInput)
      ? copy.options.apiKeyShapeWarning
      : null;

  return (
    <main className="options">
      <h1>ChatGPT Compress options</h1>

      <section className="options__section">
        <h2>{copy.options.apiKeyLabel}</h2>
        {keySet && !revealKeyField ? (
          <div className="options__key-row">
            <span className="options__badge options__badge--ok">
              {copy.options.apiKeySetIndicator}
            </span>
            <button type="button" onClick={onReplaceKey}>
              Replace key
            </button>
            <button
              type="button"
              onClick={onClearKey}
              className="options__danger"
            >
              Clear
            </button>
          </div>
        ) : (
          <div className="options__key-row">
            <input
              type="password"
              value={keyInput}
              autoComplete="off"
              spellCheck={false}
              placeholder={copy.options.apiKeyPlaceholder}
              onChange={(e) => setKeyInput(e.target.value)}
              aria-describedby={keyShapeWarning ? "key-shape-warning" : undefined}
            />
            <button
              type="button"
              onClick={onSaveKey}
              disabled={keyInput.length === 0}
            >
              Save
            </button>
            {keySet ? (
              <button
                type="button"
                onClick={() => {
                  setRevealKeyField(false);
                  setKeyInput("");
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        )}
        {keyShapeWarning ? (
          <p id="key-shape-warning" className="options__warning">
            {keyShapeWarning}
          </p>
        ) : null}
        {!keySet && !revealKeyField ? (
          <p className="options__hint">
            {copy.options.apiKeyUnsetIndicator}. The key is read only by the
            extension service worker. It is never sent anywhere except to{" "}
            <code>api.anthropic.com</code>. Keys are stored locally in{" "}
            <code>chrome.storage.local</code>.
          </p>
        ) : null}
        {revealKeyField ? (
          <p className="options__hint">
            Paste an Anthropic API key starting with <code>{API_KEY_PREFIX}</code>.
          </p>
        ) : null}
      </section>

      <section className="options__section">
        <h2>{copy.options.modelLabel}</h2>
        <select
          value={model}
          onChange={(e) => void onModelChange(e.target.value)}
        >
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </section>

      <section className="options__section">
        <h2>{copy.options.providerLabel}</h2>
        <div className="options__radio-group">
          <label className="options__radio">
            <input
              type="radio"
              name="provider"
              value="auto"
              checked={provider === "auto"}
              onChange={(e) => void onProviderChange(e.target.value)}
            />
            {copy.options.providerAuto}
          </label>
          <label className="options__radio">
            <input
              type="radio"
              name="provider"
              value="anthropic"
              checked={provider === "anthropic"}
              onChange={(e) => void onProviderChange(e.target.value)}
            />
            {copy.options.providerAnthropic}
          </label>
          <label className="options__radio">
            <input
              type="radio"
              name="provider"
              value="builtin"
              checked={provider === "builtin"}
              onChange={(e) => void onProviderChange(e.target.value)}
            />
            {copy.options.providerBuiltin}
          </label>
        </div>
        <p className="options__hint">
          {builtinStatusHint(builtinStatus)}
        </p>
      </section>

      <section className="options__section">
        <h2>Share backend</h2>
        <div className="options__key-row">
          <input
            type="url"
            value={apiBaseUrlInput}
            placeholder={DEFAULT_API_BASE_URL}
            onChange={(e) => setApiBaseUrlInput(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            onClick={onSaveApiBaseUrl}
            disabled={apiBaseUrlInput === apiBaseUrl}
          >
            Save
          </button>
          <button type="button" onClick={onResetApiBaseUrl}>
            Reset
          </button>
        </div>
        <p className="options__hint">
          The Hono API that stores shared session snapshots. Defaults to
          <code> {DEFAULT_API_BASE_URL}</code>. Set this to your deployed
          backend URL (e.g. <code>https://chatgpt-compress-api.vercel.app</code>)
          once it's live. Annotations stay local until the user explicitly
          clicks Share.
        </p>
      </section>

      <section className="options__section">
        <h2>Debug</h2>
        <label className="options__checkbox">
          <input
            type="checkbox"
            checked={debug.verboseLogging}
            onChange={(e) =>
              void onDebugChange("verboseLogging", e.target.checked)
            }
          />
          {copy.options.debugVerboseLogging}
        </label>
        <label className="options__checkbox">
          <input
            type="checkbox"
            checked={debug.showCapturedContext}
            onChange={(e) =>
              void onDebugChange("showCapturedContext", e.target.checked)
            }
          />
          {copy.options.debugShowCapturedContext}
        </label>
      </section>

      {status ? (
        <p className="options__status" role="status">
          {status}
        </p>
      ) : null}
    </main>
  );
}

function builtinStatusHint(status: BuiltinStatus): string {
  switch (status) {
    case "available":
      return copy.options.providerBuiltinAvailable;
    case "downloadable":
    case "downloading":
      return copy.options.providerBuiltinDownloadable;
    default:
      return copy.options.providerBuiltinNotAvailable;
  }
}
