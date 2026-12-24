// This build's edition. The words are in src/editions.ts.
//
// vite.config.ts and vitest.config.ts pin the variable to the value
// itself, so the comparisons below are against fixed strings and the
// other edition's words are dropped from the bundle.
import { KILNMARK, PENTAHO, resolveEditorEdition, type EditorEdition } from "./editions";

export type { EditorEdition, EditionId } from "./editions";

export const edition: EditorEdition =
  import.meta.env.VITE_PCM_EDITION === "kilnmark"
    ? KILNMARK
    : !import.meta.env.VITE_PCM_EDITION || import.meta.env.VITE_PCM_EDITION === "pentaho"
      ? PENTAHO
      : resolveEditorEdition(import.meta.env.VITE_PCM_EDITION);
