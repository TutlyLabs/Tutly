// Previews run without an origin. The browser then refuses storage, cookies and
// workers, so the code of a preview gets stand-ins that live in memory.
(() => {
  if (window.origin !== "null") return;

  // The name of a frame outlives a reload, so it carries what was stored.
  let stored = {};
  try {
    stored = JSON.parse(window.name) ?? {};
  } catch {}

  function remember(area, items) {
    stored[area] = [...items];
    window.name = JSON.stringify(stored);
    parent.postMessage({ previewStorage: window.name }, "*");
  }

  const define = (target, name, descriptor) =>
    Object.defineProperty(target, name, { configurable: true, ...descriptor });

  function createStorage(area) {
    const items = new Map(stored[area]);
    const methods = {
      getItem: (key) => items.get(String(key)) ?? null,
      setItem: (key, value) => {
        items.set(String(key), String(value));
        remember(area, items);
      },
      removeItem: (key) => {
        items.delete(String(key));
        remember(area, items);
      },
      clear: () => {
        items.clear();
        remember(area, items);
      },
      key: (index) => [...items.keys()][index] ?? null,
    };
    return new Proxy(methods, {
      get: (_, key) => {
        if (key === "length") return items.size;
        return methods[key] ?? items.get(key);
      },
      set: (_, key, value) => {
        methods.setItem(key, value);
        return true;
      },
      deleteProperty: (_, key) => {
        methods.removeItem(key);
        return true;
      },
      has: (_, key) => key in methods || items.has(key),
      ownKeys: () => [...items.keys()],
      getOwnPropertyDescriptor: (_, key) =>
        items.has(key)
          ? {
              value: items.get(key),
              writable: true,
              enumerable: true,
              configurable: true,
            }
          : undefined,
    });
  }
  for (const area of ["localStorage", "sessionStorage"]) {
    define(window, area, { value: createStorage(area) });
  }

  const cookies = new Map(stored.cookies);
  define(document, "cookie", {
    get: () => [...cookies].map((pair) => pair.join("=")).join("; "),
    set: (text) => {
      const [pair, ...attributes] = String(text).split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, Math.max(at, 0)).trim();
      const ends = attributes.some((attribute) => {
        const [key, value = ""] = attribute.split("=");
        const kind = key.trim().toLowerCase();
        if (kind === "max-age") return Number(value) <= 0;
        return kind === "expires" && Date.parse(value) <= Date.now();
      });
      if (ends) cookies.delete(name);
      else cookies.set(name, pair.slice(at + 1).trim());
      remember("cookies", cookies);
    },
  });

  // Fails like a full disk: asynchronously, where code is ready for an error.
  function refuse() {
    const request = new EventTarget();
    request.error = new DOMException("Not available in previews", "AbortError");
    request.addEventListener("error", (event) => request.onerror?.(event));
    setTimeout(() => request.dispatchEvent(new Event("error")));
    return request;
  }
  define(window, "indexedDB", {
    value: {
      open: refuse,
      deleteDatabase: refuse,
      databases: () => Promise.resolve([]),
    },
  });
  delete Navigator.prototype.serviceWorker;

  // Without an origin only a worker from the page's own blob may start.
  const NativeWorker = window.Worker;
  window.Worker = function Worker(url, options) {
    const script = new URL(url, document.baseURI).href;
    if (!script.startsWith("http")) return new NativeWorker(script, options);
    const start =
      options?.type === "module"
        ? `import ${JSON.stringify(script)};`
        : `
      const full = (url) => new URL(url, ${JSON.stringify(script)}).href;
      const { importScripts: load, fetch: get } = self;
      self.importScripts = (...urls) => load(...urls.map(full));
      self.fetch = (url, options) =>
        get(typeof url === "string" ? full(url) : url, options);
      importScripts(${JSON.stringify(script)});`;
    const blob = new Blob([start], { type: "text/javascript" });
    return new NativeWorker(URL.createObjectURL(blob), options);
  };
})();
