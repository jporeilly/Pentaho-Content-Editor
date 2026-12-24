// The product group's blocks that only some editions have.
//
// A product with a desktop tool gets a button that opens a lab file in
// it and one that draws the file as a graph; a learner app that carries
// the lab check gets the prerequisite panels. An edition without them
// offers none (src/editions.ts `desktopToolBlocks`, `envCheckBlocks`;
// toolbarBlocks.test.ts holds the two to each other).
//
// Chosen as src/edition.ts chooses the edition: by comparing the build
// variable against a fixed string, so a build carries its own edition's
// blocks and the others' text is dropped from the bundle.

export interface ProductBlock {
  label: string;
  title: string;
  /** What the block inserts. */
  text: string;
}

/** A button the Lab Files window offers beside a pipeline file. */
export interface FileInsert {
  label: string;
  title: string;
  build: (file: string) => string;
}

export interface ProductBlocks {
  /** First in the product menu: open a lab file in the desktop tool. */
  launch: ProductBlock[];
  /** After the web link button: the graph viewer and the lab checks. */
  graphAndChecks: ProductBlock[];
  /** Lab Files: the inserts for one file. */
  fileInserts: FileInsert[];
  /** Lab Files: whether a file is one the inserts are for. */
  takesInserts: (file: string) => boolean;
}

const PENTAHO_BLOCKS: ProductBlocks = {
  launch: [
    { label: "Open in PDI", title: "Button that opens a file in Spoon",
      text: `<button data-launch="spoon" data-path="files/example.ktr">Open in Pentaho Data Integration</button>\n\n` },
  ],
  // The live prerequisite panel's spelling is the whole point of having
  // a button: the attribute value picks the profile, and a typo silently
  // renders the full check instead of the course's own.
  graphAndChecks: [
    { label: "View graph", title: "Button that opens the flowchart viewer",
      text: `<button data-graph="files/example.ktr">View graph</button>\n\n` },
    { label: "Env check — full", title: "Prerequisite panel: every check, including the containers",
      text: `<div data-env-check=""></div>\n\n` },
    { label: "Env check — try-it lab", title: "Prerequisite panel: containers + MySQL + PDI + Ollama (the 2-hour lab)",
      text: `<div data-env-check="tryit"></div>\n\n` },
    { label: "Env check — server", title: "Prerequisite panel: Pentaho Server + sample data only (BA/CT/ME/SW)",
      text: `<div data-env-check="server"></div>\n\n` },
    { label: "Env check — AI", title: "Prerequisite panel: PDI + Ollama + Python + the AI lab services",
      text: `<div data-env-check="ai"></div>\n\n` },
    { label: "Env check — streaming", title: "Prerequisite panel: everything plus the MQTT/AMQP brokers",
      text: `<div data-env-check="streaming"></div>\n\n` },
  ],
  fileInserts: [
    { label: "+ PDI", title: "Insert Open-in-PDI button",
      build: (f) => `<button data-launch="spoon" data-path="files/${f}">Open in Pentaho Data Integration</button>\n\n` },
    { label: "+ Graph", title: "Insert View-graph button",
      build: (f) => `<button data-graph="files/${f}">View graph</button>\n\n` },
  ],
  takesInserts: (file) => /\.(ktr|kjb)$/i.test(file),
};

// Kilnmark runs in a browser: a guide links to its pages with the web
// link button. Its lab check is not built yet.
const KILNMARK_BLOCKS: ProductBlocks = {
  launch: [], graphAndChecks: [], fileInserts: [], takesInserts: () => false,
};

export const productBlocks: ProductBlocks =
  import.meta.env.VITE_PCM_EDITION === "kilnmark" ? KILNMARK_BLOCKS : PENTAHO_BLOCKS;
