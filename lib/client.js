/**
 * dsh-open-folder-vscode — browser half.
 *
 * DSH's chat renders every local path link as a `file` context-menu target.
 * For a directory the built-in file actions are disabled because they only
 * accept regular files. This plugin adds one more `file` contribution: when
 * the clicked path resolves to a directory, it offers "Open folder in VS Code"
 * and hands that directory to DSH's existing open-in-app host route.
 */
window.__ModuleLoader__.load({
  id: "dsh-open-folder-vscode",
  factory: () => {
    var module = { exports: {} };
    var exports = module.exports;

    /** Stable names exposed to DSH and to the tests. */
    var CONTRIBUTION_ID = "open-folder-vscode.file";
    var ACTION_ID = "open-folder-vscode";
    var APP_ID = "vscode";
    var OPEN_ROUTE = "open-in-app/open";
    var NS = "openFolderVscode";

    /** Client locale dictionaries (also used for menu labels in either UI language). */
    var zh = {
      "action.openFolder": "用 VS Code 打开文件夹",
      "action.failed": "无法在 VS Code 中打开文件夹：请确认本机已安装 VS Code，且 DSH 的「在应用中打开」可用。",
    };
    var en = {
      "action.openFolder": "Open folder in VS Code",
      "action.failed": "Could not open the folder in VS Code. Check that VS Code is installed and DSH can open folders in apps.",
    };

    /** Whether a path has a Windows drive or UNC prefix. */
    function isWindowsStylePath(value) {
      return /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\");
    }

    /** Whether a path is absolute in either spelling DSH accepts. */
    function isAbsolutePath(value) {
      return typeof value === "string" && (value.startsWith("/") || isWindowsStylePath(value));
    }

    /**
     * Resolve a workspace-relative path the same way DSH's own chat links do.
     * Absolute paths (the usual chat case) are returned unchanged so the host
     * receives its original spelling.
     */
    function resolveFolderPath(cwd, path) {
      if (isAbsolutePath(path)) return path;
      if (typeof cwd !== "string" || cwd === "" || typeof path !== "string") return path;
      var separator = isWindowsStylePath(cwd) && cwd.includes("\\") ? "\\" : "/";
      var base = cwd.replace(/[/\\]+$/, "");
      var relative = path.replace(/^(?:\.?[/\\])+/, "");
      return base + separator + relative;
    }

    /** Read the originating Session's current working directory from the native list store. */
    function sessionCwd(sessions, sessionId) {
      try {
        var state = sessions.list.getSnapshot();
        var projected = state.projectionsBySession[sessionId];
        var row = state.byId[sessionId];
        var value = projected && projected.values && projected.values.workingDirectory;
        if (typeof value !== "string") value = row && row.projectionValues && row.projectionValues.workingDirectory;
        if (typeof value !== "string") value = row && row.cwd;
        return typeof value === "string" ? value : undefined;
      } catch (_error) {
        return undefined;
      }
    }

    /**
     * Confirm with the Host that the path is a directory.
     * workspaceFiles.list succeeds only for directories; stat only accepts files.
     */
    async function isDirectory(remote, sessionId, path, signal) {
      if (!isAbsolutePath(path)) return false;
      try {
        var result = await remote.workspaceFiles.list(sessionId, path, signal);
        return result !== null && result !== undefined && result.ok === true;
      } catch (_error) {
        return false;
      }
    }

    /** Ask DSH's built-in open-in-app host route to launch VS Code on one directory. */
    async function openInVscode(fetcher, path) {
      var response;
      try {
        response = await fetcher(OPEN_ROUTE, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ app: APP_ID, path: path }),
        });
      } catch (_cause) {
        throw new Error("VS Code launch request failed");
      }
      if (!response.ok) {
        var detail = "";
        try {
          detail = (await response.text()).slice(0, 200);
        } catch (_error) {
          /* The status is enough when the error body is unreadable. */
        }
        throw new Error("VS Code launch request failed: HTTP " + response.status + (detail === "" ? "" : " " + detail));
      }
    }

    var inject = [
      "contextMenus",
      "locale",
      "remote",
      "remote.workspaceFiles",
      "sessions",
    ];

    /** Register dictionaries and the directory-only file-target menu contribution. */
    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en });
      }, "dsh-open-folder-vscode: dictionaries");
      var t = ctx.locale.bind(NS);
      ctx.effect(function () {
        return ctx.contextMenus.register({
          id: CONTRIBUTION_ID,
          target: "file",
          /* Ahead of the built-in open-in-app file rows (order 100), so the
             working action is the first thing seen on a folder link. */
          order: 50,
          resolve: async function (target, signal) {
            if (target === null || target === undefined || typeof target.path !== "string") return [];
            if (typeof target.sessionId !== "string" || target.sessionId === "") return [];
            var cwd = sessionCwd(ctx.sessions, target.sessionId);
            var path = resolveFolderPath(cwd, target.path);
            if (!(await isDirectory(ctx.remote, target.sessionId, path, signal))) return [];
            if (signal && signal.aborted) return [];
            return [{
              id: ACTION_ID,
              label: t("action.openFolder"),
              failureLabel: t("action.failed"),
              run: function () {
                return openInVscode(function (input, init) { return globalThis.fetch(input, init); }, path);
              },
            }];
          },
        });
      }, "dsh-open-folder-vscode: folder context-menu contribution");
    }

    exports.apply = apply;
    exports.inject = inject;
    /** Pure helpers exposed for the dependency-free test suite. */
    exports.__test__ = {
      isWindowsStylePath: isWindowsStylePath,
      isAbsolutePath: isAbsolutePath,
      resolveFolderPath: resolveFolderPath,
      sessionCwd: sessionCwd,
      isDirectory: isDirectory,
      openInVscode: openInVscode,
      CONTRIBUTION_ID: CONTRIBUTION_ID,
      ACTION_ID: ACTION_ID,
      APP_ID: APP_ID,
      OPEN_ROUTE: OPEN_ROUTE,
      NS: NS,
      zh: zh,
      en: en,
    };
    return module.exports;
  },
});
