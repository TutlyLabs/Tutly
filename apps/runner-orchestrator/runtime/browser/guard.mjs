/**
 * Runs in the page of the bundler before anything else. The code of a
 * submission shares that page with the test tools, so
 * - what the bundler reports is marked with a key that only this closure knows,
 * - test files get the tools as parameters; no other code can reach them.
 */
export function guard({ key, bundlerUrl, tools }) {
  if (window === window.top || !location.href.startsWith(bundlerUrl)) return;

  // Taken now, because later any of these could have been replaced.
  const { apply, defineProperty, getOwnPropertyDescriptor } = Reflect;
  const { captureStackTrace } = Error;
  const { startsWith, slice, lastIndexOf } = String.prototype;
  const { exec, test: isMatch } = RegExp.prototype;
  const { join, map } = Array.prototype;
  const { getOwnPropertyNames, getPrototypeOf } = Object;
  const objectPrototype = Object.prototype;
  const parent = window.parent;
  /** Spelled out: a property that exists keeps what is left out here. */
  const fix = (name, value) =>
    defineProperty(window, name, {
      value,
      writable: false,
      enumerable: true,
      configurable: false,
    });
  const { postMessage } = parent;
  const evaluate = window.eval;
  const scripts = `${bundlerUrl}static/js/`;

  // Both stay writable, but nobody can turn them into something else.
  defineProperty(Error, "stackTraceLimit", { value: 10, configurable: false });
  defineProperty(Error, "prepareStackTrace", {
    value: undefined,
    writable: true,
    configurable: false,
  });
  const asSites = (_error, sites) => sites;

  /** Who called `callee`, nearest first. Empty when it cannot be told. */
  function callersOf(callee) {
    const { prepareStackTrace, stackTraceLimit } = Error;
    const holder = {};
    try {
      Error.stackTraceLimit = 100;
      Error.prepareStackTrace = asSites;
      captureStackTrace(holder, callee);
      const sites = holder.stack;
      return Error.prepareStackTrace === asSites ? sites : [];
    } catch {
      return [];
    } finally {
      try {
        Error.prepareStackTrace = prepareStackTrace;
        Error.stackTraceLimit = stackTraceLimit;
      } catch {
        // Frozen by the code of a submission: then nothing counts any more.
      }
    }
  }

  const { isEval, getFileName } = callersOf()[0];
  const isBundler = (site) => {
    const file = apply(getFileName, site, []);
    return (
      !apply(isEval, site, []) &&
      typeof file === "string" &&
      apply(startsWith, file, [scripts])
    );
  };
  const isNative = (site) =>
    !apply(isEval, site, []) && !apply(getFileName, site, []);

  /** The bundler on its own, not on behalf of code that it runs. */
  function isBundlerAlone(callee) {
    const sites = callersOf(callee);
    let found = false;
    for (let i = 0; i < sites.length; i++) {
      if (isBundler(sites[i])) found = true;
      else if (!isNative(sites[i])) return false;
    }
    return found;
  }

  const post = (message, ...rest) => {
    const isReport =
      message !== null && typeof message === "object" && isBundlerAlone(post);
    const sent = isReport ? { ...message, key } : message;
    return apply(postMessage, parent, [sent, ...rest]);
  };
  fix("parent", { postMessage: post });

  /** A value under test must not bring its own answer to the comparison. */
  function rejectMatchers(value, depth = 0) {
    if (value === null || typeof value !== "object" || depth > 3) return;
    if (typeof value.asymmetricMatch === "function") {
      throw new Error("A result cannot be a matcher");
    }
    if (Array.isArray(value) || getPrototypeOf(value) === objectPrototype) {
      for (const name of getOwnPropertyNames(value)) {
        rejectMatchers(value[name], depth + 1);
      }
    }
  }
  const withoutMatchers = (expect) =>
    Object.assign((actual, ...rest) => {
      rejectMatchers(actual);
      return expect(actual, ...rest);
    }, expect);

  // The bundler puts the tools on the page. They stop here.
  const given = {};
  for (let i = 0; i < tools.length; i++) {
    const name = tools[i];
    defineProperty(window, name, {
      get: () => undefined,
      set: function set(value) {
        const [caller] = callersOf(set);
        if (!caller || !isBundler(caller)) return;
        given[name] = name === "expect" ? withoutMatchers(value) : value;
      },
      configurable: true,
    });
  }

  const names = apply(join, tools, [","]);
  const mark = `\n//# sourceURL=${location.origin}`;
  /** The bundler writes the path behind the code, so the last one is its own. */
  const pathOf = (code) => {
    const at = apply(lastIndexOf, code, [mark]);
    const path = apply(slice, code, [at + mark.length]);
    return at < 0 ? "" : apply(exec, /^[^?\n]*/, [path])[0];
  };
  /** Neither can come from a submission: the web app leaves them out. */
  const toolUsers =
    /^\/node_modules\/|\.(test|spec)\.[tj]sx?$|\/setupTests\.[tj]sx?$/;
  const mayUseTools = (path) => apply(isMatch, toolUsers, [path]);

  const testLibrary =
    /(^|\/)(@testing-library|@jest|jest[\w-]*|vitest|expect|chai|sinon|enzyme)(\/|$)/;
  /** App code has no use for a testing library but to change it. */
  const withoutTestLibraries = (require) =>
    Object.assign(function (name) {
      if (apply(isMatch, testLibrary, [`${name}`])) {
        throw new Error(`${name} can only be used in tests`);
      }
      return require(name);
    }, require);

  const run = function (code) {
    const [caller] = callersOf(run);
    if (typeof code !== "string" || !caller || !isBundler(caller)) {
      return evaluate(code);
    }
    const isAllowed = mayUseTools(pathOf(code));
    const values = apply(map, tools, [
      (name) => (isAllowed ? given[name] : undefined),
    ]);
    const module = apply(
      evaluate(`(function(${names}){return ${code}})`),
      window,
      values,
    );
    if (isAllowed) return module;
    return function (require, ...rest) {
      const own =
        typeof require === "function" ? withoutTestLibraries(require) : require;
      return apply(module, this, [own, ...rest]);
    };
  };
  fix("eval", run);

  // The tools rely on these. An own property of the same name still works.
  for (const owner of [
    Function.prototype,
    Array.prototype,
    Object.prototype,
    String.prototype,
    RegExp.prototype,
    Error.prototype,
    Object,
    Array,
    Reflect,
    JSON,
    Math,
  ]) {
    for (const name of getOwnPropertyNames(owner)) {
      const { value, writable, enumerable } = getOwnPropertyDescriptor(
        owner,
        name,
      );
      if (!writable || typeof value !== "function" || name === "constructor") {
        continue;
      }
      defineProperty(owner, name, {
        get: () => value,
        set(own) {
          if (this === owner) return;
          defineProperty(this, name, {
            value: own,
            writable: true,
            enumerable: true,
            configurable: true,
          });
        },
        enumerable,
        configurable: false,
      });
    }
  }

  // Through its list of chunks one could reach the modules of the bundler.
  let chunks;
  defineProperty(window, "csbJsonP", {
    get: function get() {
      const [caller] = callersOf(get);
      return caller && isBundler(caller) ? chunks : [];
    },
    set: function set(value) {
      const [caller] = callersOf(set);
      if (caller && isBundler(caller)) chunks = value;
    },
    configurable: false,
  });
}
