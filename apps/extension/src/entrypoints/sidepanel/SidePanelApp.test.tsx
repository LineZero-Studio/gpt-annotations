import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { installChromeMock } from "../../test/mock-chrome";
import { SidePanelApp } from "./SidePanelApp";

let chromeHandle: ReturnType<typeof installChromeMock>;

async function flushAsync(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("<SidePanelApp />", () => {
  it("renders the not-on-chatgpt empty state on a non-chatgpt host", async () => {
    chromeHandle = installChromeMock({
      id: 1,
      url: "https://example.com/path",
      active: true,
    });

    render(<SidePanelApp />);
    await flushAsync();

    expect(
      screen.getByText(/Open this side panel on chatgpt\.com/i),
    ).toBeDefined();
  });

  it("renders the active-session view on a chatgpt.com conversation", async () => {
    chromeHandle = installChromeMock({
      id: 2,
      url: "https://chatgpt.com/c/6a01832a-a100-83ea-8370-7751b5c4b688",
      active: true,
    });

    render(<SidePanelApp />);
    await flushAsync();

    expect(screen.getByText("6a01832a…")).toBeDefined();
    expect(
      screen.getByText(/Hold Alt and click any part of an assistant message/i),
    ).toBeDefined();
  });

  it("renders the new-chat hint on chatgpt.com without a conversation ID", async () => {
    chromeHandle = installChromeMock({
      id: 3,
      url: "https://chatgpt.com/",
      active: true,
    });

    render(<SidePanelApp />);
    await flushAsync();

    expect(
      screen.getByText(/Open a conversation in ChatGPT to start a session/i),
    ).toBeDefined();
  });

  it("re-renders when the active tab is updated", async () => {
    chromeHandle = installChromeMock({
      id: 4,
      url: "https://example.com",
      active: true,
    });

    render(<SidePanelApp />);
    await flushAsync();
    expect(
      screen.queryByText(/Open this side panel on chatgpt\.com/i),
    ).not.toBeNull();

    act(() => {
      chromeHandle.fireUpdated({
        id: 4,
        url: "https://chatgpt.com/c/abcdef12-aaaa-bbbb-cccc-1234567890ab",
        active: true,
      });
    });

    await waitFor(() => {
      expect(screen.getByText("abcdef12…")).toBeDefined();
    });
  });
});
