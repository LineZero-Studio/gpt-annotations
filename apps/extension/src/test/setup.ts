import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  // Order matters: unmount React first so useEffect cleanup functions can
  // still read `chrome.*`. Then drop the chrome stub.
  cleanup();
  vi.unstubAllGlobals();
});
