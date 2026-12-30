import { act } from "react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { en } from "@/i18n/resources/en";
import { ActionRegistryProvider, createActionRegistry, createActionScopeStore } from "@/actions";
import { useOverlayRegistration } from "@/keyboard";
import { usePaneFindShortcut } from "@/pane-find";
import { createDeferred } from "@/test-utils/deferred";
import type { DesktopMenuBridge } from "../host";
import { DesktopPageFind } from "./index.web";

function Editor({ active, open }: { active: boolean; open(): boolean }) {
  usePaneFindShortcut({ active, onShortcut: open });
  return null;
}

function Dialog() {
  const modal = useOverlayRegistration({
    keys: ["Escape"],
    active: true,
    layer: 20,
    onKeyDown: () => false,
  });
  return (
    <div ref={modal.ref}>
      <button type="button">Continue</button>
    </div>
  );
}

async function desktop(findInPage: NonNullable<DesktopMenuBridge["findInPage"]>) {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en } } });
  let requestFind = () => {};
  window.paseoDesktop = {
    platform: "darwin",
    menu: { findInPage },
    events: {
      on(event, receive) {
        if (event === "find") requestFind = () => receive(undefined);
        return () => {};
      },
    },
  };
  return {
    i18n,
    requestFind: () => {
      act(requestFind);
    },
  };
}

it("prefers active pane search, then searches previews on Enter without matching the widget", async () => {
  const requests: unknown[] = [];
  const { i18n, requestFind } = await desktop(async (input) => {
    requests.push({
      ...input,
      excluded: Boolean(document.querySelector("input")?.closest("[inert]")),
    });
    return { current: input.forward ? 1 : 2, total: 2 };
  });
  const open = vi.fn(() => true);
  const app = (editing: boolean) => (
    <I18nextProvider i18n={i18n}>
      <Editor active={editing} open={open} />
      <DesktopPageFind />
    </I18nextProvider>
  );
  const view = render(app(true));
  try {
    requestFind();
    expect(open).toHaveBeenCalledTimes(1);
    expect(view.queryByRole("textbox")).toBeNull();
    view.rerender(app(false));
    requestFind();
    const input = await view.findByRole("textbox");
    await userEvent.keyboard("alpha{Enter}");
    await vi.waitFor(() => expect(view.getByRole("status").textContent).toBe("1 of 2"));
    expect(document.activeElement).toBe(input);
    await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
    await vi.waitFor(() => expect(view.getByRole("status").textContent).toBe("2 of 2"));
    expect(requests).toEqual([
      { query: "alpha", forward: true, restart: true, excluded: true },
      { query: "alpha", forward: false, restart: false, excluded: true },
    ]);
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(view.queryByRole("textbox")).toBeNull());
    expect(requests.at(-1)).toMatchObject({ query: "" });
    requestFind();
    await view.findByRole("textbox");
    const scopes = createActionScopeStore();
    const actions = createActionRegistry({ scopes });
    const dialog = render(
      <ActionRegistryProvider actions={actions} scopes={scopes}>
        <Dialog />
      </ActionRegistryProvider>,
    );
    try {
      const button = dialog.getByRole("button", { name: "Continue" });
      await vi.waitFor(() => expect(document.activeElement).toBe(button));
      requestFind();
      expect(view.queryByRole("textbox")).toBeNull();
      expect(document.activeElement).toBe(button);
    } finally {
      dialog.unmount();
    }
  } finally {
    view.unmount();
    delete window.paseoDesktop;
  }
});

it.each(["Escape", "Close", "navigation"])(
  "ignores late replies after %s during a search",
  async (action) => {
    const pending = createDeferred<{ current: number; total: number }>();
    const { i18n, requestFind } = await desktop((input) =>
      input.query ? pending.promise : Promise.resolve({ current: 0, total: 0 }),
    );
    const view = render(
      <I18nextProvider i18n={i18n}>
        <button type="button">Destination</button>
        <DesktopPageFind />
      </I18nextProvider>,
    );
    try {
      requestFind();
      const input = await view.findByRole("textbox");
      await userEvent.keyboard("alpha{Enter}");
      await view.findByText("Searching…");
      const destination = view.getByText("Destination");
      if (action === "Escape") await userEvent.keyboard("{Escape}");
      if (action === "Close") await userEvent.click(view.getByLabelText("Close Find"));
      if (action === "navigation") act(() => destination.focus());
      await vi.waitFor(() => expect(input.isConnected).toBe(false));
      destination.focus();
      await act(async () => pending.resolve({ current: 1, total: 2 }));
      expect(document.activeElement).toBe(destination);
      expect(view.queryByRole("textbox")).toBeNull();
    } finally {
      view.unmount();
      delete window.paseoDesktop;
    }
  },
);
