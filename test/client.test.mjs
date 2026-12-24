import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFileSync(path.join(ROOT, name), "utf8");

let loaded;
async function loadPlugin() {
  if (loaded !== undefined) return loaded;
  let definition;
  globalThis.window = {
    __ModuleLoader__: {
      load(value) {
        definition = value;
      },
    },
  };
  await import(pathToFileURL(path.join(ROOT, "lib/client.js")).href);
  assert.ok(definition, "client bundle registers with the module loader");
  const fakeReact = {
    createElement(type, props, ...children) {
      return { type, props: { ...props, children } };
    },
    useState(initial) {
      return [initial, () => {}];
    },
  };
  loaded = definition.factory((name) => {
    if (name === "react") return fakeReact;
    throw new Error(`unexpected platform module: ${name}`);
  });
  return loaded;
}

function makeHarness(options = {}) {
  const calls = { list: [], registered: [], icons: [], slotInjections: [], effects: [], dictionaries: {}, fetch: [] };
  const state = options.sessionsState ?? {
    projectionsBySession: {},
    byId: {
      s1: { cwd: "D:\\work\\project", projectionValues: {} },
    },
  };
  const ctx = {
    effect(fn, label) {
      calls.effects.push(label);
      const dispose = fn();
      if (typeof dispose === "function") calls.disposers.push(dispose);
    },
    locale: {
      register(ns, dictionaries) {
        calls.dictionaries[ns] = dictionaries;
        return () => {};
      },
      bind(ns) {
        return (key) => calls.dictionaries[ns].zh[key];
      },
    },
    contextMenus: {
      register(contribution) {
        calls.registered.push(contribution);
        return () => {};
      },
    },
    slots: {
      inject(name, callback) {
        calls.slotInjections.push(name);
        return callback();
      },
      register(options, component) {
        calls.icons.push({ options, component });
        return () => {};
      },
    },
    remote: {
      workspaceFiles: {
        async list(sessionId, targetPath, signal) {
          calls.list.push({ sessionId, path: targetPath, signal });
          if (options.listError) throw options.listError;
          return typeof options.listResult === "function"
            ? options.listResult(sessionId, targetPath)
            : options.listResult ?? { ok: true, value: { path: "", entries: [], truncated: false } };
        },
      },
    },
    sessions: {
      list: { getSnapshot: () => state },
    },
  };
  calls.disposers = [];
  return { ctx, calls };
}

test("manifest and display metadata are complete", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.name, "dsh-open-folder-vscode");
  assert.equal(pkg.version, "0.1.2");
  assert.equal(pkg.type, "module");
  assert.equal(pkg.main, "lib/index.js");
  assert.equal(pkg.exports["./client"], "./lib/client.js");
  assert.equal(pkg.exports["./icon"], "./icon.svg");
  assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
  assert.equal(pkg.dsh.client.platform, "web");
  assert.equal(pkg.engines.dsh, "^0.3.0-rc.4 || ^0.4.0-alpha.1");
  for (const required of ["lib/**/*.js", "locale/*.json", "icon.svg", "cordis.patch.yml", "README.md", "LICENSE"]) {
    assert.ok(pkg.files.includes(required), `files includes ${required}`);
  }
  for (const locale of ["en", "zh"]) {
    const messages = JSON.parse(read(`locale/${locale}.json`));
    assert.ok(messages.meta.title.length > 0);
    assert.ok(messages.meta.description.length > 0);
  }
  const patch = read("cordis.patch.yml");
  assert.match(patch, /id: open-folder-vscode/);
  assert.match(patch, /name: dsh-open-folder-vscode/);
  const icon = read("icon.svg");
  assert.match(icon, /<svg[^>]+width="36"[^>]+height="36"[^>]+viewBox="0 0 36 36"/);
  assert.ok(Buffer.byteLength(icon) < 256 * 1024);
  for (const forbidden of ["<script", "<style", "<image", "<foreignObject", "<text", "onload="]) {
    assert.ok(!icon.includes(forbidden), `icon avoids ${forbidden}`);
  }
});

test("absolute paths and workspace-relative paths resolve like DSH chat", async () => {
  const { __test__: t } = await loadPlugin();
  assert.equal(t.isAbsolutePath("/home/me/project"), true);
  assert.equal(t.isAbsolutePath("D:\\work\\project"), true);
  assert.equal(t.isAbsolutePath("D:/work/project"), true);
  assert.equal(t.isAbsolutePath("\\\\server\\share\\dir"), true);
  assert.equal(t.isAbsolutePath("src/folder"), false);
  assert.equal(t.resolveFolderPath("D:\\work\\project", "D:\\work\\project\\demo-folder"), "D:\\work\\project\\demo-folder");
  assert.equal(t.resolveFolderPath("D:\\work\\project", "demo-folder"), "D:\\work\\project\\demo-folder");
  assert.equal(t.resolveFolderPath("D:\\work\\project\\", "./demo-folder"), "D:\\work\\project\\demo-folder");
  assert.equal(t.resolveFolderPath("/home/me/project", "crates/demo"), "/home/me/project/crates/demo");
  assert.equal(t.resolveFolderPath(undefined, "relative"), "relative");
});

test("sessionCwd follows the current working directory projection", async () => {
  const { __test__: t } = await loadPlugin();
  assert.equal(t.sessionCwd({ list: { getSnapshot: () => ({ projectionsBySession: { s: { values: { workingDirectory: "/work/demo" } } }, byId: {} }) } }, "s"), "/work/demo");
  assert.equal(t.sessionCwd({ list: { getSnapshot: () => ({ projectionsBySession: {}, byId: { s: { projectionValues: { workingDirectory: "/work/demo" }, cwd: "/old" } } }) } }, "s"), "/work/demo");
  assert.equal(t.sessionCwd({ list: { getSnapshot: () => ({ projectionsBySession: {}, byId: { s: { cwd: "D:\\fallback" } } }) } }, "s"), "D:\\fallback");
  assert.equal(t.sessionCwd({ list: { getSnapshot: () => { throw new Error("not ready"); } } }, "s"), undefined);
});

test("isDirectory trusts only a successful workspaceFiles.list result", async () => {
  const { __test__: t } = await loadPlugin();
  const calls = [];
  const signal = new AbortController().signal;
  const remote = {
    workspaceFiles: {
      async list(sessionId, p, s) {
        calls.push([sessionId, p, s]);
        return { ok: true, value: { path: "", entries: [], truncated: false } };
      },
    },
  };
  assert.equal(await t.isDirectory(remote, "s1", "D:\\work\\folder", signal), true);
  assert.deepEqual(calls, [["s1", "D:\\work\\folder", signal]]);

  const fileRemote = { workspaceFiles: { list: async () => ({ ok: false, error: { code: "workspace-file/not-directory" } }) } };
  assert.equal(await t.isDirectory(fileRemote, "s1", "D:\\work\\file.rs", signal), false);
  const failingRemote = { workspaceFiles: { list: async () => { throw new Error("offline"); } } };
  assert.equal(await t.isDirectory(failingRemote, "s1", "D:\\work\\folder", signal), false);
  let called = false;
  const noCallRemote = { workspaceFiles: { list: async () => { called = true; return { ok: true }; } } };
  assert.equal(await t.isDirectory(noCallRemote, "s1", "relative/folder", signal), false);
  assert.equal(called, false);
});

test("openInVscode calls the built-in directory launch route with the exact payload", async () => {
  const { __test__: t } = await loadPlugin();
  const calls = [];
  await t.openInVscode(async (input, init) => {
    calls.push({ input, init });
    return new Response('{"ok":true}', { status: 200, headers: { "content-type": "application/json" } });
  }, "D:\\work\\folder with spaces");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input, "open-in-app/open");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(calls[0].init.body), { app: "vscode", path: "D:\\work\\folder with spaces" });
});

test("openInVscode surfaces HTTP and transport failures", async () => {
  const { __test__: t } = await loadPlugin();
  await assert.rejects(
    t.openInVscode(async () => new Response('{"code":"bad-request","message":"unknown or unavailable app: vscode"}', { status: 400 }), "D:\\work\\folder"),
    /HTTP 400.*unknown or unavailable app: vscode/,
  );
  await assert.rejects(
    t.openInVscode(async () => { throw new TypeError("network down"); }, "D:\\work\\folder"),
    /VS Code launch request failed/,
  );
});

test("apply registers a file-target contribution and opens directories only", async (t) => {
  const plugin = await loadPlugin();
  const h = makeHarness({ listResult: (sessionId, targetPath) => ({ ok: targetPath === "D:\\work\\project\\demo-folder", value: { path: "", entries: [], truncated: false } }) });
  plugin.apply(h.ctx);

  assert.deepEqual(plugin.inject, ["contextMenus", "locale", "slots", "remote", "remote.workspaceFiles", "sessions"]);
  assert.equal(h.calls.registered.length, 1);
  const contribution = h.calls.registered[0];
  assert.equal(contribution.id, "open-folder-vscode.file");
  assert.equal(contribution.target, "file");
  assert.equal(contribution.order, 50);
  assert.ok(h.calls.dictionaries["openFolderVscode"].zh["action.openFolder"].includes("VS Code"));
  assert.ok(h.calls.effects.length >= 2);
  assert.deepEqual(h.calls.slotInjections, ["contextMenu.icon"]);
  assert.equal(h.calls.icons.length, 1);
  assert.deepEqual(h.calls.icons[0].options, { name: "contextMenu.icon", key: "open-folder-vscode.vscode" });
  assert.equal(typeof h.calls.icons[0].component, "function");

  const controller = new AbortController();
  const actions = await contribution.resolve({ sessionId: "s1", path: "demo-folder" }, controller.signal);
  assert.equal(h.calls.list.length, 1);
  assert.deepEqual({ sessionId: h.calls.list[0].sessionId, path: h.calls.list[0].path }, { sessionId: "s1", path: "D:\\work\\project\\demo-folder" });
  assert.equal(actions.length, 1);
  assert.equal(actions[0].id, "open-folder-vscode");
  assert.equal(actions[0].label, "用 VS Code 打开文件夹");
  assert.deepEqual(actions[0].icon, { key: "open-folder-vscode.vscode", src: "open-in-app/icon/vscode" });
  assert.match(actions[0].failureLabel, /无法在 VS Code 中打开文件夹/);

  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const fetched = [];
  globalThis.fetch = async (input, init) => {
    fetched.push({ input, init });
    return new Response('{"ok":true}', { status: 200 });
  };
  await actions[0].run();
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].input, "open-in-app/open");
  assert.deepEqual(JSON.parse(fetched[0].init.body), { app: "vscode", path: "D:\\work\\project\\demo-folder" });

  const fileActions = await contribution.resolve({ sessionId: "s1", path: "demo-folder\\src\\main.rs" }, controller.signal);
  assert.deepEqual(fileActions, []);

  const aborted = new AbortController();
  aborted.abort();
  assert.deepEqual(await contribution.resolve({ sessionId: "s1", path: "demo-folder" }, aborted.signal), []);
});

test("the registered menu icon renders the VS Code image from the app catalog", async () => {
  const plugin = await loadPlugin();
  const h = makeHarness();
  plugin.apply(h.ctx);
  const { component } = h.calls.icons[0];
  const image = component({ icon: { key: "open-folder-vscode.vscode", src: "open-in-app/icon/vscode" } });
  assert.equal(image.type, "img");
  assert.equal(image.props.src, "open-in-app/icon/vscode");
  assert.equal(image.props.width, 14);
  assert.equal(image.props.height, 14);
  assert.equal(image.props.alt, "");
  assert.equal(image.props.draggable, false);
  assert.equal(typeof image.props.onError, "function");
  assert.equal(component({ icon: { key: "open-folder-vscode.vscode", src: "" } }), null);
});

test("apply leaves non-files, unknown sessions and list failures untouched", async () => {
  const plugin = await loadPlugin();
  const h = makeHarness({ listError: new Error("host unavailable") });
  plugin.apply(h.ctx);
  const contribution = h.calls.registered[0];
  assert.deepEqual(await contribution.resolve({ sessionId: "missing", path: "relative/folder" }, new AbortController().signal), []);
  assert.deepEqual(await contribution.resolve({ sessionId: "s1", path: "D:\\work\\project\\folder" }, new AbortController().signal), []);
  assert.deepEqual(await contribution.resolve(null, new AbortController().signal), []);
  assert.deepEqual(await contribution.resolve({ sessionId: "s1", path: 42 }, new AbortController().signal), []);
});

test("action.run rejects when the launch route rejects, so DSH shows the localized failure", async (t) => {
  const plugin = await loadPlugin();
  const h = makeHarness({ listResult: { ok: true, value: { path: "", entries: [], truncated: false } } });
  plugin.apply(h.ctx);
  const action = (await h.calls.registered[0].resolve({ sessionId: "s1", path: "D:\\work\\project" }, new AbortController().signal))[0];
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response('{"message":"unknown or unavailable app: vscode"}', { status: 400 });
  await assert.rejects(action.run(), /HTTP 400/);
  assert.match(action.failureLabel, /无法在 VS Code 中打开文件夹/);
});
