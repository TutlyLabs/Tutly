/** Submitted pages run in their own origin, away from the app's session. */
export const STATIC_PREVIEW_SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups";

const STORAGE_SHIM = `<script>
(function () {
  function createStorage() {
    var items = new Map();
    return {
      getItem: function (key) { return items.has(String(key)) ? items.get(String(key)) : null; },
      setItem: function (key, value) { items.set(String(key), String(value)); },
      removeItem: function (key) { items.delete(String(key)); },
      clear: function () { items.clear(); },
      key: function (index) { var keys = Array.from(items.keys()); return index < keys.length ? keys[index] : null; },
      get length() { return items.size; }
    };
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { window[name].length; } catch (_) {
      Object.defineProperty(window, name, { value: createStorage(), configurable: true });
    }
  });
})();
</script>`;

/** A separate origin has no web storage, so give pages an in-memory one. */
export function withStorageShim(html: string) {
  const head = /<head\b[^>]*>/i;
  if (head.test(html)) {
    return html.replace(head, (tag) => `${tag}${STORAGE_SHIM}`);
  }
  return html.replace(
    /^\s*(?:<!doctype[^>]*>)?/i,
    (doctype) => `${doctype}${STORAGE_SHIM}`,
  );
}
