import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import { addStandins } from "../../scripts/isolate-preview.mjs";

const standins = readFileSync(
  path.resolve(import.meta.dirname, "../../public/preview/standins.js"),
  "utf8",
);

interface Preview {
  localStorage: Storage & Record<string, unknown>;
  document: { cookie: string };
  indexedDB: IDBFactory;
  navigator: object;
  Worker: unknown;
  name: string;
}

function openPreview({ origin = "null", name = "" } = {}) {
  class Navigator {
    get serviceWorker() {
      throw new Error("refused");
    }
  }
  class NativeWorker {}
  const messages: unknown[] = [];
  const page: Record<string, unknown> = {
    origin,
    name,
    Navigator,
    navigator: new Navigator(),
    Worker: NativeWorker,
    document: { baseURI: "https://app.example/sandpack/index.html" },
    parent: { postMessage: (message: unknown) => messages.push(message) },
    EventTarget,
    Event,
    DOMException,
    setTimeout,
  };
  page.window = page;
  vm.runInNewContext(standins, page);
  return { page: page as unknown as Preview, messages, NativeWorker };
}

describe("preview stand-ins", () => {
  it("keeps what the code stores when the preview is reloaded", () => {
    const { page, messages } = openPreview();
    page.localStorage.setItem("todos", '["milk"]');
    page.localStorage.color = "red";
    expect(page.localStorage.length).toBe(2);
    expect(Object.keys(page.localStorage)).toEqual(["todos", "color"]);
    expect(page.localStorage.getItem("nothing")).toBeNull();
    expect(messages.at(-1)).toEqual({ previewStorage: page.name });

    const { page: reloaded } = openPreview({ name: page.name });
    expect(reloaded.localStorage.getItem("todos")).toBe('["milk"]');
    delete reloaded.localStorage.color;
    expect("color" in reloaded.localStorage).toBe(false);
    reloaded.localStorage.clear();
    expect(reloaded.localStorage.length).toBe(0);
  });

  it("ignores a name that holds something else", () => {
    expect(openPreview({ name: "main" }).page.localStorage.length).toBe(0);
    expect(openPreview({ name: "null" }).page.localStorage.length).toBe(0);
  });

  it("keeps cookies until they end", () => {
    const { document } = openPreview().page;
    document.cookie = "theme=dark; path=/";
    document.cookie = "a=b=c";
    document.cookie = "gone=1";
    document.cookie = "gone=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    expect(document.cookie).toBe("theme=dark; a=b=c");
  });

  it("refuses a database without throwing", async () => {
    const request = openPreview().page.indexedDB.open("notes");
    await new Promise((resolve) => (request.onerror = resolve));
    expect(request.error?.name).toBe("AbortError");
  });

  it("hides service workers and leaves other pages alone", () => {
    expect("serviceWorker" in openPreview().page.navigator).toBe(false);
    const app = openPreview({ origin: "https://app.example" });
    expect(app.page.localStorage).toBeUndefined();
    expect(app.page.Worker).toBe(app.NativeWorker);
  });
});

describe("the bundler page", () => {
  it("loads the stand-ins before anything else, once", () => {
    const page = addStandins('<html><head lang="en"><script src="a.js">');
    expect(page).toBe(
      '<html><head lang="en"><script src="/preview/standins.js"></script><script src="a.js">',
    );
    expect(addStandins(page)).toBe(page);
    expect(() => addStandins("<p>")).toThrow("no <head>");
  });

  it("is only served behind the relay and without an origin", async () => {
    const rewrites = await nextConfig.rewrites?.();
    expect(rewrites).toContainEqual({
      source: "/sandpack",
      destination: "/preview/relay.html",
    });
    const rules = (await nextConfig.headers?.()) ?? [];
    const policy = rules
      .find(({ source }) => source === "/sandpack/:path+")
      ?.headers.find(({ key }) => key === "Content-Security-Policy")?.value;
    expect(policy).toMatch(/^sandbox allow-scripts /);
    expect(policy).not.toContain("allow-same-origin");
  });
});
