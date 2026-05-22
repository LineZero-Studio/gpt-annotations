import { startCsSwHost } from "../background/cs-sw-host";
import { startCompressionPipeline } from "../background/compression-pipeline";
import { pruneOldRecords } from "../background/inflight-recovery";

/**
 * Background service worker.
 *
 *   - story 03-01: open the side panel when the user clicks the toolbar icon
 *   - story 03-06: accept content-script keep-alive ports
 *   - epic 05: run the Anthropic compression pipeline, route stream events
 *     back, and persist in-flight state for side-panel recovery
 */

export default defineBackground(() => {
  void chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => {
      console.error("compress.background.setPanelBehavior", error);
    });

  startCsSwHost();
  startCompressionPipeline();

  // Sweep stale in-flight records left over from a previous SW lifetime.
  void pruneOldRecords();
});
