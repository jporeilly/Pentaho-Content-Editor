import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { EDITIONS as ENGINE_EDITIONS } from "@app/edition/editions";
import { KILNMARK } from "./editions";

// The Kilnmark edition's installer: a Tauri overlay over the one shell,
// its own art and licence text, and its own words in the setup wizard.
// Nothing here builds an installer; it reads the files a build would.

const at = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = (p: string) => readFileSync(at(p), "utf8");

const overlay = JSON.parse(read("desktop/src-tauri/tauri.kilnmark.conf.json"));
const base = JSON.parse(read("desktop/src-tauri/tauri.conf.json"));
const forbidden = ENGINE_EDITIONS.kilnmark.forbiddenWords;

/** The forbidden words a text holds, as whole words, any case. */
function forbiddenIn(text: string): string[] {
  return forbidden.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
}

/** Every string a value holds, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** NSIS `!define NAME "value"` lines, as a map. */
function defines(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/^\s*!define\s+(\w+)\s+"([^"]*)"/gm)) out[m[1]] ??= m[2];
  return out;
}

/** A script's lines that are not comments. */
const code = (text: string, comment: RegExp) =>
  text.split(/\r?\n/).filter((l) => l.trim() && !comment.test(l.trim()));

describe("the Kilnmark editor's installer", () => {
  it("has its own name, program file and identifier", () => {
    expect(overlay.productName).toBe(KILNMARK.appName);
    expect(overlay.app.windows[0].title).toBe(KILNMARK.appName);
    expect(overlay.mainBinaryName).toBe("kilnmark-content-editor");
    expect(overlay.identifier).toBe("com.kilnmark.content-editor");
    // A second edition with the first one's identifier would share its
    // settings folder and its uninstall entry.
    expect(overlay.identifier).not.toBe(base.identifier);
    expect(overlay.productName).not.toBe(base.productName);
  });

  it("keeps the window the default edition's window, but for its title", () => {
    const { title: _a, ...ours } = overlay.app.windows[0];
    const { title: _b, ...theirs } = base.app.windows[0];
    expect(ours).toEqual(theirs);
  });

  it("names no word the edition forbids", () => {
    const found = strings(overlay).flatMap((s) => forbiddenIn(s).map((w) => `${w} in "${s}"`));
    expect(found).toEqual([]);
  });

  it("carries its own art, every file of it present", () => {
    const nsis = overlay.bundle.windows.nsis;
    const files = [...overlay.bundle.icon, nsis.installerIcon, nsis.headerImage, nsis.sidebarImage];
    for (const f of files) {
      expect(f, f).toMatch(/^icons\/kilnmark\//);
      expect(existsSync(at(`desktop/src-tauri/${f}`)), f).toBe(true);
    }
  });

  it("builds its pages and its backend as the same edition", () => {
    // Both halves go through with-edition, so the installer's name, the
    // pages inside it and the backend's marker cannot be three editions.
    const cmd: string = overlay.build.beforeBuildCommand;
    expect(cmd).toMatch(/with-edition\.mjs kilnmark npm run build:ui/);
    expect(cmd).toMatch(/with-edition\.mjs kilnmark npm run stage:app/);
    const stage = read("desktop/scripts/stage-app.ps1");
    expect(stage).toMatch(/edition\.txt/);
    expect(stage).toContain(`kilnmark = "${KILNMARK.appName}"`);
  });

  it("shows its own licence text, with none of the forbidden words", () => {
    expect(overlay.bundle.licenseFile).toBe("../../LICENSE.kilnmark.txt");
    const licence = read("LICENSE.kilnmark.txt");
    expect(licence.split(/\r?\n/)[0]).toBe(KILNMARK.appName);
    expect(forbiddenIn(licence)).toEqual([]);
  });

  it("the licence check finds a forbidden word when there is one", () => {
    expect(forbiddenIn(read("LICENSE.txt")).length).toBeGreaterThan(0);
  });
});

describe("the setup wizard's words", () => {
  const hooks = read("desktop/src-tauri/nsis/hooks.nsh");
  const ours = read("desktop/src-tauri/nsis/kilnmark-hooks.nsh");
  const template = read("desktop/src-tauri/nsis/installer.nsi");

  it("the Kilnmark hooks define every word the shared hooks would default", () => {
    expect(overlay.bundle.windows.nsis.installerHooks).toBe("nsis/kilnmark-hooks.nsh");
    const defaults = Object.keys(defines(hooks)).filter((n) => n.startsWith("PCE_EDITION_"));
    expect(defaults.length).toBeGreaterThan(0);
    const mine = defines(ours);
    for (const name of defaults) {
      expect(mine[name], name).toBeTruthy();
      expect(forbiddenIn(mine[name]), name).toEqual([]);
    }
    // Defined first, then the shared hooks: a define after the include
    // would lose to the default.
    expect(ours.indexOf("!define PCE_EDITION_HINT_KEY")).toBeLessThan(ours.indexOf('!include "'));
    expect(ours).toMatch(/!include "\$\{__FILEDIR__\}\\hooks\.nsh"/);
  });

  it("looks for the manager, and records its hint, under the edition's own names", () => {
    const mine = defines(ours);
    expect(mine.PCE_EDITION_MANAGER).toBe(KILNMARK.managerName);
    expect(mine.PCE_EDITION_ID).toBe(overlay.identifier);
    expect(defines(hooks).PCE_EDITION_ID).toBe(base.identifier);
  });

  it("writes no product name into the template or the shared hooks outside the defaults", () => {
    const literal = /pentaho|kilnmark/i;
    const inTemplate = code(template, /^;/).filter((l) => literal.test(l));
    expect(inTemplate).toEqual([]);
    const inHooks = code(hooks, /^;/).filter((l) => literal.test(l) && !/^\s*!define PCE_EDITION_/.test(l));
    expect(inHooks).toEqual([]);
  });

  it("writes none into the shell or its start-up page", () => {
    const literal = /pentaho|kilnmark/i;
    for (const f of ["desktop/src-tauri/src/main.rs", "desktop/src-tauri/src/server.rs"]) {
      expect(code(read(f), /^\/\//).filter((l) => literal.test(l)), f).toEqual([]);
    }
    expect(read("desktop/dist/index.html")).not.toMatch(literal);
  });
});
