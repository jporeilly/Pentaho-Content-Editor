// The editor's own words, per edition.
//
// The editor previews with the Content Manager's Engine, and that Engine
// builds as editions (its docs/EDITIONS.md): one code base, one build
// for each product's courses, chosen at build time by VITE_PCM_EDITION.
// The editor follows the same switch, so an editor and the Engine inside
// it are always the same edition. This file holds what the EDITOR shows
// an author; the Engine's words stay in the manager's src/edition.
//
// Never write a product's name into a component. Add a field here and
// read it from `edition` (src/edition.ts). `editionLeaks.test.ts` counts
// the lines that still break this and fails when the count goes up.
//
// This file is plain data with no build variable in it, so the Vite
// config, the tests and the scripts can all read it. Each edition is its
// own constant, written out in full, and src/edition.ts compares against
// fixed strings, so a build carries one edition's words and drops the
// other's.

export type EditionId = "pentaho" | "kilnmark";

export interface EditorEdition {
  id: EditionId;
  /** This app's name: the header, the splash, the window. */
  appName: string;
  /** The learner's app this editor writes courses for. */
  managerName: string;
  /** How the setup page describes the folder it needs. */
  managerCheckoutHint: string;
  /** Placeholder path on the setup page. */
  managerPathExample: string;
  /** What a course teaches, in a sentence: "Ask about <subject>". */
  chatSubject: string;
  /** The docs search the AI can ground in. */
  docsLegend: string;
  docsToggle: string;
  sourcesLabel: string;
  /** What the Link block inserts as its example address. */
  linkExample: string;
  /** The toolbar's product group: its menu label. */
  toolbarGroup: string;
  /** Does this edition's product open lab files in a desktop tool and
   *  draw them as a graph? The buttons that write `data-launch="spoon"`
   *  and `data-graph`, and the environment check panels, belong to it. */
  desktopToolBlocks: boolean;
  /** Does this edition's learner app carry the lab environment check?
   *  The `data-env-check` panels need the provisioning scripts behind
   *  them, and an edition without those would draw an empty panel. */
  envCheckBlocks: boolean;
  /** Where Publish sends a course, as named in a sentence. */
  publishTarget: string;
  publishTargetRepo: string;
  /** Placeholders in the forms. Examples only; never saved. */
  placeholders: {
    courseTitle: string;
    contactEmail: string;
    accreditationTitle: string;
    watermark: string;
    signatoryTitle: string;
    /** New lab: an example title, and an example outline. */
    labTitle: string;
    labOutline: string;
  };
  /** Lab Files: the button's tooltip, and the hint under the title
   *  (text between backticks is set as code). */
  labFilesTitle: string;
  labFilesHint: string;
  /** The Ember theme's one-line description. */
  emberHint: string;
  /** The page icon's tile, as a hex colour, until the window has its
   *  own. The letter on it is the name's first. */
  tileColour: string;
}

export const PENTAHO: EditorEdition = {
  id: "pentaho",
  appName: "Pentaho Content Editor",
  managerName: "Pentaho Content Manager",
  managerCheckoutHint: "typically a clone of Pentaho-Content-Manager",
  managerPathExample: "C:\\path\\to\\Pentaho-Content-Manager",
  chatSubject: "Pentaho / PDI",
  docsLegend: "Pentaho docs grounding",
  docsToggle: "Ground AI output in the Pentaho docs (GitBook MCP)",
  sourcesLabel: "📚 Grounded in Pentaho docs:",
  linkExample: "https://docs.pentaho.com",
  toolbarGroup: "Pentaho",
  desktopToolBlocks: true,
  envCheckBlocks: true,
  publishTarget: "Pentaho-Courses",
  publishTargetRepo: "the Pentaho-Courses repo",
  placeholders: {
    courseTitle: "e.g. Pentaho Data Integration Basics",
    contactEmail: "academy@pentaho.com",
    accreditationTitle: "Pentaho Data Integration Developer - Practitioner Level",
    watermark: "PENTAHO",
    signatoryTitle: "President Pentaho - A Leo Software Group Company",
    labTitle: "e.g. Install Spoon",
    labOutline: "Points to cover, one per line — e.g. open Spoon; add CSV input; preview; run",
  },
  labFilesTitle: "Manage this lab's downloadable files (.ktr / .kjb / data)",
  labFilesHint:
    "Add `.ktr`/`.kjb` transformations or data, then insert a button that opens them in Spoon or the graph viewer.",
  emberHint: "Warm dark, Pentaho amber accent",
  tileColour: "#0c0c0e",
};

export const KILNMARK: EditorEdition = {
  id: "kilnmark",
  appName: "Kilnmark Content Editor",
  managerName: "Kilnmark Content Manager",
  managerCheckoutHint: "the folder that holds the Content Manager's code",
  managerPathExample: "C:\\path\\to\\content-manager",
  chatSubject: "Kilnmark",
  // Kilnmark has no docs search yet. The setting stays, off by default
  // and with no address, for the day it has one.
  docsLegend: "Docs grounding",
  docsToggle: "Ground AI output in a docs search (MCP)",
  sourcesLabel: "📚 Grounded in the docs:",
  linkExample: "https://example.com",
  toolbarGroup: "Kilnmark",
  // Kilnmark runs in a browser. A guide links to its pages with the web
  // link button; there is no desktop tool to open a lab file in.
  desktopToolBlocks: false,
  // Kilnmark labs run on the Starter Pack; its check is not built yet.
  envCheckBlocks: false,
  publishTarget: "the Kilnmark course repository",
  publishTargetRepo: "the Kilnmark course repository",
  placeholders: {
    courseTitle: "e.g. Pipeline Designer - Practitioner",
    contactEmail: "academy@example.com",
    accreditationTitle: "Kilnmark Pipeline Designer - Practitioner",
    watermark: "KILNMARK",
    signatoryTitle: "Title as printed",
    labTitle: "e.g. Build your first pipeline",
    labOutline: "Points to cover, one per line, e.g. add a source; filter the rows; run the pipeline; check the result",
  },
  labFilesTitle: "Manage this lab's downloadable files",
  labFilesHint: "Add the data files this lab reads and its finished answer, then link them from the guide.",
  emberHint: "Warm dark, amber accent",
  tileColour: "#e6590c",
};

export const EDITOR_EDITIONS: Record<EditionId, EditorEdition> = {
  pentaho: PENTAHO,
  kilnmark: KILNMARK,
};

export const DEFAULT_EDITION: EditionId = "pentaho";

/** The edition a backend says it is, from its /api/health answer. One
 *  that says nothing predates editions, so it is the default's. The
 *  pages compare this with their own edition and load no course from a
 *  backend of another: it would list that edition's courses, or none. */
export function backendEdition(health: { edition?: string } | null | undefined): string {
  return health?.edition || DEFAULT_EDITION;
}

function unknownEdition(value: string): never {
  throw new Error(`Unknown edition "${value}". Known editions: ${Object.keys(EDITOR_EDITIONS).join(", ")}.`);
}

/** The edition a name stands for. Empty means the default; an unknown
 *  name is an error, never a quiet fall back to another edition. */
export function resolveEditorEdition(value: string | undefined | null): EditorEdition {
  if (!value) return EDITOR_EDITIONS[DEFAULT_EDITION];
  return (EDITOR_EDITIONS as Record<string, EditorEdition>)[value] ?? unknownEdition(value);
}
