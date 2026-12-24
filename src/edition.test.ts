import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { edition as engineEdition } from "@app/edition";
import { EDITIONS as ENGINE_EDITIONS } from "@app/edition/editions";
import { edition } from "./edition";
import { EDITOR_EDITIONS, KILNMARK, PENTAHO, backendEdition, resolveEditorEdition } from "./editions";
import { BLOCKS } from "./Toolbar";

// The editor builds as editions, on the same switch as the Engine it
// previews with (the Content Manager's docs/EDITIONS.md). Run this file
// both ways: `npx vitest run`, then
// `node scripts/with-edition.mjs kilnmark npx vitest run`.

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Every string a value holds, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** The forbidden words a text holds, as whole words, any case. */
function forbiddenIn(text: string, words: string[]): string[] {
  return words.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
}

describe("the editor's editions", () => {
  it("is the same edition as the Engine it previews with", () => {
    // One variable decides both. An editor of one edition around an
    // Engine of another would preview a course in the wrong product's
    // words and tracks.
    expect(edition.id).toBe(engineEdition.id);
  });

  it("has an editor edition for every edition of the Engine, and no other", () => {
    expect(Object.keys(EDITOR_EDITIONS).sort()).toEqual(Object.keys(ENGINE_EDITIONS).sort());
  });

  it("names the manager as the Engine's edition names itself", () => {
    for (const id of Object.keys(EDITOR_EDITIONS) as (keyof typeof EDITOR_EDITIONS)[]) {
      expect(EDITOR_EDITIONS[id].managerName, id).toBe(ENGINE_EDITIONS[id].appName);
    }
  });

  it("takes the default when no edition is named, and refuses an unknown one", () => {
    expect(resolveEditorEdition(undefined)).toBe(PENTAHO);
    expect(resolveEditorEdition("")).toBe(PENTAHO);
    expect(resolveEditorEdition("kilnmark")).toBe(KILNMARK);
    expect(() => resolveEditorEdition("Kilnmark")).toThrow(/Unknown edition/);
    expect(() => resolveEditorEdition("other")).toThrow(/Unknown edition/);
  });

  it("reads a backend's edition, and takes an old backend for the default's", () => {
    expect(backendEdition({ edition: "kilnmark" })).toBe("kilnmark");
    expect(backendEdition({})).toBe("pentaho");
    expect(backendEdition(null)).toBe("pentaho");
  });

  it("holds the same forbidden words as the backend's edition file", () => {
    // api/edition.py keeps its own copy for the writing prompts. Two
    // lists drift, so this reads the Python and compares.
    const py = readFileSync(here("../api/edition.py"), "utf8");
    const block = /KILNMARK = Edition\([\s\S]*?forbidden_words=\(([\s\S]*?)\),\n\)/.exec(py)?.[1] ?? "";
    const words = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(words).toEqual(ENGINE_EDITIONS.kilnmark.forbiddenWords);
  });

  it("gives each edition its own name", () => {
    const names = Object.values(EDITOR_EDITIONS).map((e) => e.appName);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("the words an edition must not use", () => {
  // The Engine's edition holds the list (none for the default). Every
  // word the editor's own edition carries is checked against it.
  for (const [id, words] of Object.entries(EDITOR_EDITIONS)) {
    const forbidden = ENGINE_EDITIONS[id as keyof typeof ENGINE_EDITIONS].forbiddenWords;
    it(`${id}: none of its own words is forbidden`, () => {
      const found = strings(words).flatMap((s) => forbiddenIn(s, forbidden).map((w) => `${w} in "${s}"`));
      expect(found).toEqual([]);
    });
  }

  it("the check finds a forbidden word when there is one", () => {
    const forbidden = ENGINE_EDITIONS.kilnmark.forbiddenWords;
    expect(forbidden.length).toBeGreaterThan(0);
    expect(forbiddenIn(`Open in ${forbidden[0]}`, forbidden)).toEqual([forbidden[0]]);
    expect(forbiddenIn("Open the pipeline", forbidden)).toEqual([]);
  });

  it("the toolbar offers no block whose label, tip or text uses one", () => {
    const forbidden = engineEdition.forbiddenWords;
    const found = BLOCKS.flatMap((b) =>
      forbiddenIn(`${b.group} ${b.label} ${b.title} ${b.build("").text}`, forbidden).map((w) => `${w} in "${b.label}"`));
    expect(found).toEqual([]);
  });
});

describe("product names written into the editor's screens", () => {
  // A ratchet, as the Content Manager's leaks.test.ts is: the count of
  // code lines under src/ that still name a product may go down, never
  // up. Comments and tests are not counted, nor is the edition data
  // (editions.ts, productBlocks.ts).
  //
  // A product's TERMS count as well as its name: the first Kilnmark
  // build was read unpacked and still said "e.g. Install Spoon" in the
  // new-lab window, which a count of names alone had passed.
  const BASELINE = 0;
  const terms = Object.values(ENGINE_EDITIONS).flatMap((e) => e.forbiddenWords);
  const NAMES = new RegExp(`pentaho|kilnmark|\\b(${terms.join("|")})\\b`, "i");

  it("counts a product's terms, not only its name", () => {
    expect(NAMES.test('placeholder="e.g. Install Spoon"')).toBe(true);
    expect(NAMES.test("const isPipeline = (n) => /\\.(ktr|kjb)$/i.test(n);")).toBe(true);
    expect(NAMES.test("const shop = whoops(transformationally);")).toBe(false);
  });

  function leaks(): string[] {
    const out: string[] = [];
    const dir = here("./");
    for (const name of readdirSync(dir, { recursive: true }) as string[]) {
      const file = name.replace(/\\/g, "/");
      if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
      if (file === "editions.ts" || file === "edition.ts" || file === "productBlocks.ts") continue;
      let inBlock = false;
      readFileSync(`${dir}/${file}`, "utf8").split(/\r?\n/).forEach((line, i) => {
        const t = line.trim();
        if (inBlock) { if (t.includes("*/")) inBlock = false; return; }
        if (t.startsWith("/*") || t.startsWith("{/*")) { if (!t.includes("*/")) inBlock = true; return; }
        if (t.startsWith("//") || t.startsWith("*")) return;
        const code = line.replace(/\s\/\/ .*$/, "");
        if (NAMES.test(code)) out.push(`${file}:${i + 1}: ${t.slice(0, 100)}`);
      });
    }
    return out;
  }

  it(`is at most ${BASELINE} lines`, () => {
    const found = leaks();
    expect(found.length, `\n${found.join("\n")}\n`).toBeLessThanOrEqual(BASELINE);
  });
});
