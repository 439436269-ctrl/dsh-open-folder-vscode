/**
 * Host half of dsh-open-folder-vscode.
 *
 * The capability lives in the browser half. The host entry only makes the
 * bundle a loadable Cordis plugin; VS Code is launched through DSH's built-in
 * open-in-app host route, so no extra process or filesystem access is needed.
 */
export function apply() {}
