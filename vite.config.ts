import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveEditorEdition } from "./src/editions";

// The Pentaho Content Editor. A plain browser app - no Tauri runtime -
// that reads and writes the courses in the Pentaho Content Manager
// repository next door.
//
// Why it points at a sibling directory: the editor's preview must render
// a lab EXACTLY as the learner app does, so it imports that app's
// Engine (27 modules) rather than keeping a copy. A copy is what the
// two of them had before, and the preview drifted: it showed a heading
// learners never see, at 1.23:1 contrast, and counted steps on labs that
// do not track them. One Engine, imported, is the whole point.
//
// Override the location with PCM_REPO when the app lives elsewhere.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const appRepo = resolve(process.env.PCM_REPO ?? here("../Pentaho-Content-Manager"));
const appSrc = resolve(appRepo, "src");
if (!existsSync(resolve(appSrc, "components", "MarkdownBody.tsx"))) {
  throw new Error(
    `Cannot find the Pentaho Content Manager Engine at ${appSrc}.\n` +
    `The editor imports it so the preview matches the learner app exactly.\n` +
    `Set PCM_REPO to the app's repository root and start again.`,
  );
}

// The editor's OWN version. It used to read the app's, which is how a
// release cut for editor-only work still got built and installed as an
// app release no VM would ever receive.
const pkgVersion = JSON.parse(readFileSync(here("./package.json"), "utf8")).version as string;

// The Engine's version, baked in beside the editor's own.
//
// It costs nothing from a checkout, where the preview always imports
// whatever the sibling repo has this minute. It matters once the editor
// is INSTALLED: the Engine is bundled at build time, so a packaged
// editor previews with the Engine it shipped with while pointing at a
// checkout that has moved on. That drift is invisible unless the app
// says which one it is carrying - and "the preview doesn't match the
// app" is precisely the bug this whole alias exists to prevent.
const appVersion = (() => {
  try {
    return JSON.parse(readFileSync(resolve(appRepo, "package.json"), "utf8")).version as string;
  } catch {
    return "unknown";
  }
})();

// Which edition this build is (src/editions.ts). The manager's Engine
// reads the same variable, so the editor and the Engine inside it are
// always one edition. A name that is no edition stops the build here.
const edition = resolveEditorEdition(process.env.VITE_PCM_EDITION);

export default defineConfig({
  plugins: [
    react(),
    {
      // index.html is written for the default edition. Its title shows
      // until the app draws, and its icon carries the name's first
      // letter on the edition's tile, so all three follow the edition.
      name: "pce-edition-page",
      transformIndexHtml: (html) =>
        html
          .replace(/<title>[^<]*<\/title>/, `<title>${edition.appName}</title>`)
          .replace(/%3E[A-Z]%3C\/text%3E/, `%3E${edition.appName[0]}%3C/text%3E`)
          .replace(/fill='%23[0-9a-f]{6}'/, `fill='%23${edition.tileColour.slice(1)}'`),
    },
  ],
  base: "./",

  define: {
    // Pinned to the value itself, an empty one included, so the choice
    // in src/edition.ts (and the Engine's, in the manager's
    // src/edition/index.ts) is settled at build time.
    "import.meta.env.VITE_PCM_EDITION": JSON.stringify(process.env.VITE_PCM_EDITION ?? ""),
    __APP_VERSION__: JSON.stringify(pkgVersion),
    __PCM_VERSION__: JSON.stringify(appVersion),
  },

  build: {
    target: "esnext",
    // NOT dist/. In this suite dist/ is where a built INSTALLER lands,
    // and Vite empties its own outDir on every build - so an installer
    // collected there would be deleted by the next `npm run build`, and
    // before that was noticed it got packaged INTO the installer. The
    // sibling apps avoid the collision by building their UI to
    // frontend/dist; this project's source is at the root, so the UI
    // output is named instead.
    outDir: "ui",
  },

  resolve: {
    // ONE React, whoever imports it.
    //
    // The preview imports the Content Manager's source through `@app`,
    // and those files `import React from "react"` - which resolves
    // relative to THEIR location, so it finds the app's node_modules and
    // the bundle ends up with two Reacts. Two Reacts means two hook
    // dispatchers, and the second one is null: the production bundle
    // died on the first `useState` with "Cannot read properties of null".
    //
    // It was invisible for as long as the editor only ever ran from the
    // dev server, which resolves the bare specifier to this project's
    // copy. The packaged build is the first thing to actually RUN the
    // bundle, and it crashed to a blank window on launch.
    //
    // dedupe fixes resolution; the aliases make it explicit for the
    // sub-paths (react/jsx-runtime) that dedupe alone does not cover.
    dedupe: ["react", "react-dom"],
    alias: {
      react: here("./node_modules/react"),
      "react-dom": here("./node_modules/react-dom"),
      // The learner app's source, imported for preview fidelity.
      "@app": appSrc,
      // Engine components import these at module load; outside Tauri
      // they must resolve to browser-safe no-ops. See src/shims/*.
      "@tauri-apps/plugin-opener": here("./src/shims/tauri-opener.ts"),
      "@tauri-apps/api/core": here("./src/shims/tauri-core.ts"),
      "@tauri-apps/api/window": here("./src/shims/tauri-window.ts"),
    },
  },

  server: {
    port: 5273,
    strictPort: true,
    open: "/",
    fs: {
      // Vite refuses to serve files outside the project root unless they
      // are allow-listed, and the Engine lives outside it by design.
      allow: [here("."), appRepo],
    },
  },

  clearScreen: false,
});
