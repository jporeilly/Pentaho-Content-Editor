// Web link buttons: a button in a guide that opens a web page (the EMQX
// Dashboard at http://localhost:18083, Keycloak's admin console, the
// Pentaho User Console) in the learner's default browser.
//
// The Content Manager already draws them. A course.json launcher with a
// `url` is a URL launcher, and `<button data-launch="<key>">` in a guide
// becomes its LauncherButton, which asks the Rust side to open the URL.
// What was missing was a way to make one without hand-editing two files
// and keeping a key spelled the same in both. These helpers are that
// glue; the dialogs are LinkButtonModal and the Course settings section.

/** One course.json `launchers` entry, as much as this editor needs. */
export interface LauncherEntry {
  label?: string;
  action?: string;
  url?: string;
  windows?: string;
  linux?: string;
  macos?: string;
  [key: string]: unknown;
}

export type Launchers = Record<string, LauncherEntry>;

/** An editable row for a URL launcher. */
export interface LinkRow {
  key: string;
  label: string;
  url: string;
  action: string;
}

/** A desktop-program launcher (Spoon, Schema Workbench) - never touched here. */
export function isProgramLauncher(l: LauncherEntry | undefined): boolean {
  return !!l && !l.url && !!(l.windows || l.linux || l.macos);
}

/** The course's URL launchers as editable rows, in course.json order. */
export function linkRows(launchers: Launchers | undefined): LinkRow[] {
  return Object.entries(launchers ?? {})
    .filter(([, l]) => !!l && typeof l.url === "string")
    .map(([key, l]) => ({
      key,
      label: l.label ?? "",
      url: l.url ?? "",
      action: l.action ?? "",
    }));
}

/** "EMQX Dashboard" -> "emqx-dashboard", unique against `taken`. */
export function launcherKeyFor(label: string, taken: Iterable<string>): string {
  const base = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "link";
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
  }
}

/** Why a row cannot be saved, or null when it can. */
export function linkRowProblem(row: LinkRow): string | null {
  if (!row.label.trim()) return "Give the button a name, e.g. EMQX Dashboard.";
  const url = row.url.trim();
  if (!url) return "Enter the address it opens, e.g. http://localhost:18083.";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `"${url}" is not a web address. Start it with http:// or https://.`;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "Only http:// and https:// addresses open in the browser.";
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(row.key)) {
    return `The key "${row.key}" may hold only lower-case letters, digits and dashes.`;
  }
  return null;
}

/** Rebuild the `launchers` map: program launchers stay exactly as they
 *  were (and where they were), URL launchers become `rows`. Keys any
 *  launcher carries that this editor doesn't show ride along. */
export function mergeLinkRows(launchers: Launchers | undefined, rows: LinkRow[]): Launchers {
  const out: Launchers = {};
  for (const [key, l] of Object.entries(launchers ?? {})) {
    if (l && typeof l.url !== "string") out[key] = l;
  }
  for (const r of rows) {
    const prev = launchers?.[r.key] ?? {};
    const entry: LauncherEntry = { ...prev, label: r.label.trim(), url: r.url.trim() };
    if (r.action.trim()) entry.action = r.action.trim();
    else delete entry.action;
    out[r.key] = entry;
  }
  return out;
}

/** The verb the button shows before the name, as the Engine defaults it. */
export function actionFor(row: Pick<LinkRow, "action">): string {
  return row.action.trim() || "Open";
}

/** Markdown for the guide. The visible text is the author's to change. */
export function linkButtonMarkup(row: LinkRow): string {
  const text = `${actionFor(row)} ${row.label.trim()}`.replace(/[<>]/g, "");
  return `<button data-launch="${row.key}">${text}</button>\n\n`;
}
