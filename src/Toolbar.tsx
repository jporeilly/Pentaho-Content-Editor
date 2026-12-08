// Insert-block toolbar. Blocks are organised into a few grouped dropdown
// menus (Heading / Callout / List / Text / Media / Code / Block / Pentaho)
// plus a couple of standalone buttons, so the toolbar stays compact.
// Each menu inserts the chosen block at the caret.

import { CODE_LANGUAGES, codeFence } from "@app/components/codeLanguages";
import { useEffect, useMemo, useState } from "react";
import { Menu } from "./Menu";
import { CommandPalette } from "./CommandPalette";
import type { Command } from "./commandRanking";
import { toggleWrap } from "./markdownKeys";
import { placeholderRange } from "./placeholder";
import { TableModal } from "./TableModal";
import { TabsModal } from "./TabsModal";
import { tidyTableAt } from "./tableBuilder";
import { CALLOUT_KINDS, buildCallout } from "./callouts";
import { CalloutModal } from "./CalloutModal";
import { LinkButtonModal } from "./LinkButtonModal";
import { outlineOf, scrollTopForLine } from "./outline";
import { tabsInBody, tabLink, navButton } from "./tabLinks";
import { pageLinkFor, type CoursePage } from "./pageLinks";
import { headingAnchorId } from "@app/components/MarkdownBody";
import { TEXT_COLOURS } from "@app/components/textColours";
import { applyColour } from "./textColour";
import { restoreCaret } from "./caret";
import { DEFAULT_FIGURE_WIDTH, houseFigure } from "./houseFigure";

// Inline formatting. These share `toggleWrap` with the keyboard
// shortcuts rather than re-implementing the wrap, so a button and its
// Ctrl-key can never disagree about what "bold" does - including the
// unwrap-on-second-press that stops ****doubled**** markers.
interface Format {
  label: string;
  title: string;
  marker: string;
  /** Modifier class, so the button previews what it does. */
  cls: string;
}

const FORMATS: Format[] = [
  { label: "B", title: "Bold (Ctrl+B)", marker: "**", cls: "is-bold" },
  { label: "I", title: "Italic (Ctrl+I)", marker: "*", cls: "is-italic" },
  { label: "</>", title: "Inline code", marker: "`", cls: "is-code" },
  { label: "S", title: "Strikethrough", marker: "~~", cls: "is-strike" },
];

interface ToolbarProps {
  /** The live textarea element, for selection-aware insertion. */
  textarea: HTMLTextAreaElement | null;
  /** Current body value. */
  value: string;
  /** Commit a new body value + desired caret position. */
  onChange: (next: string, caret?: number) => void;
  /** The course's pages, in sidebar order, for Link to page. */
  pages?: CoursePage[];
  /** The page being edited - left out of Link to page. */
  currentSlug?: string;
  /** course.json `platform`; "windows11" (COURSE-STANDARD 3.5) means no
   *  macOS / Linux tab is offered. */
  platform?: string;
  /** The open course's id - the web link dialog saves into its course.json. */
  course?: string;
}

/** COURSE-STANDARD 3.5's placeholder for a walkthrough still to record. */
export const WALKTHROUGH_PLACEHOLDER =
  `<figure>\n\n<figcaption class="pcm-video-caption">Walkthrough: coming soon</figcaption>\n\n</figure>\n\n`;

/** COURSE-STANDARD 3.5's placeholder for an INTERACTIVE walkthrough still to
 *  record: the figure Media Studio's Export to course (Also the interactive
 *  player) fills with the embedded player, with only its caption until then.
 *  The Content Manager draws it as the video placeholder's caption row. */
export const INTERACTIVE_WALKTHROUGH_PLACEHOLDER =
  `<figure class="pcm-walkthrough">\n\n<figcaption>Interactive walkthrough: coming soon</figcaption>\n\n</figure>\n\n`;

interface Block {
  /** Menu group; standalone buttons use "". */
  group: string;
  label: string;
  title: string;
  build: (sel: string) => { text: string };
  /** Open a dialog instead of inserting build()'s text straight away.
   *  build() stays the fallback, and is what the placeholder probe
   *  and the block tests exercise. */
  dialog?: "table" | "tabs" | "tidy" | "callout" | "link";
}

// A selection is used as image alt text only when it looks like one: a
// single line with no markdown link/image syntax. Selecting a whole block
// and choosing Image used to wrap that block as the alt text.
const altFrom = (s: string) => (s && !/[\n\[\]()]/.test(s) ? s : "alt text");

/**
 * Does the selection look like a path to an image rather than a caption?
 *
 * Because the obvious way to use these blocks is the one that did not
 * work: paste the path, select it, choose Image. That put the PATH in
 * the alt slot and left the placeholder as the src, so the author then
 * moved the filename across by hand - which is the copy-paste the menu
 * was supposed to save.
 *
 * Deliberately narrow. One token, no whitespace, ending in an image
 * extension: a caption almost never looks like that, and guessing wrong
 * in the other direction - treating a sentence as a path - produces a
 * broken image instead of a slightly wrong caption.
 */
const IMAGE_PATH = /^\S+\.(png|jpe?g|gif|webp|svg|bmp|avif)(#[^\s]*)?$/i;
const looksLikePath = (s: string) => IMAGE_PATH.test(s.trim());

/** The src for an image block: the selection when it is a path. */
const srcFrom = (s: string, fallback: string) =>
  looksLikePath(s) ? s.trim() : fallback;

/** The alt for an image block: never the path the author just pasted. */
const altForImage = (s: string) => (looksLikePath(s) ? "alt text" : altFrom(s));
// Exported for the coverage test: the Callout menu and the Engine's
// tag parser are two lists in two files, and nothing tied them together
// until a kind (Success) turned out to render fine but have no button.
export const BLOCKS: Block[] = [
  // ── Headings ──
  // Largest first, then the untracked pair in the same order. A menu of
  // headings that does not run H1, H2, H3 makes the reader check.
  //
  // H1 is never a step - only ## and ### are - and a LEADING one is
  // stripped entirely, because the guide header already shows the lab
  // title from manifest.json. So the label says where it works.
  { group: "Heading", label: "Title (H1, mid-guide)", title: "Large heading, never tracked. A leading H1 is stripped — the lab title comes from the manifest",
    build: (s) => ({ text: `# ${s || "Part Two"}\n\n` }) },
  { group: "Heading", label: "Step (H2)", title: "Heading — a tracked step with a checkbox",
    build: (s) => ({ text: `## ${s || "Step title"}\n\n` }) },
  { group: "Heading", label: "Sub-step (H3)", title: "Sub-heading (also a tracked step)",
    build: (s) => ({ text: `### ${s || "Sub-step"}\n\n` }) },
  // Untracked headings. The marker is an HTML comment, so it shows in
  // no renderer anywhere and travels with the heading when it is
  // renamed, moved or copied into another lab. The section keeps its
  // anchor and its place in "On this page" - it loses the checkbox and
  // stops counting toward the step total, which is the whole point:
  // Troubleshooting is not a step the learner works through.
  { group: "Heading", label: "Section (H2, untracked)", title: "Heading with NO checkbox — for Troubleshooting and the like; not counted as a step",
    build: (s) => ({ text: `## ${s || "Troubleshooting"} <!-- no-step -->\n\n` }) },
  { group: "Heading", label: "Sub-section (H3, untracked)", title: "Sub-heading with NO checkbox; not counted as a step",
    build: (s) => ({ text: `### ${s || "If something goes wrong"} <!-- no-step -->\n\n` }) },
  // The toggle for a heading ALREADY written lives under ☑ Tracking in
  // the lab-action bar, not here. This menu inserts; that one changes
  // what exists, and it is the same question the page-level control
  // answers - "does this track?" - one level down.

  // ── Callouts ──
  // Generated from the shared registry so the menu, the dialog and the
  // Engine cannot drift. buildCallout quotes EVERY line of the
  // selection - the old concatenation prefixed only the first, so a
  // selected paragraph fell out of the blockquote after line one.
  ...CALLOUT_KINDS.map((k): Block => ({
    group: "Callout", label: k.label, title: k.title,
    build: (s) => ({ text: buildCallout({ tag: k.tag, body: s || k.sample }) }),
  })),
  { group: "Callout", label: "Callout — with title", title: "Pick the kind and give the panel a title strip", dialog: "callout",
    build: (s) => ({ text: buildCallout({ tag: "Note", title: "Title", body: s || "Body." }) }) },
  { group: "Callout", label: "Quote", title: "Plain quote — an untagged blockquote, rendered as a casual italic quote",
    build: (s) => ({ text: buildCallout({ tag: "", body: s || "Quoted text." }) }) },

  // ── Lists ──
  { group: "List", label: "Bullets", title: "Bulleted list",
    build: (s) => ({ text: `- ${s || "First item"}\n- Second item\n- Third item\n\n` }) },
  { group: "List", label: "Numbered", title: "Numbered list",
    build: (s) => ({ text: `1. ${s || "First"}\n2. Second\n3. Third\n\n` }) },
  { group: "List", label: "Task list", title: "Checklist the learner can tick off (GitHub-flavoured task list)",
    build: (s) => ({ text: `- [ ] ${s || "First thing to do"}\n- [ ] Second thing\n\n` }) },

  // ── Media ──
  // The house figure (COURSE-STANDARD 6, the checker's S303), the one form
  // a course picture takes; the upload / paste / drop path writes it too,
  // with the width read from the picture. The centred and float variants
  // are gone: every picture is centred now, and a float is not a house
  // figure. Set the width to the picture's on-screen size.
  { group: "Media", label: "Image", title: "Centred picture with a caption: the house figure (../_assets/images/…)",
    build: (s) => {
      // A pasted path's #w=NNN size hint becomes the width attribute.
      const src = srcFrom(s, "../_assets/images/example.png");
      const hint = /#w=(\d+)$/.exec(src);
      return { text: houseFigure(hint ? src.slice(0, hint.index) : src, altForImage(s), hint ? Number(hint[1]) : DEFAULT_FIGURE_WIDTH) };
    } },
  // Course videos live on Vimeo, so that is the default the button
  // writes. An Unlisted video's link carries an access hash as a second
  // path segment and the player refuses the bare id without it, so the
  // placeholder keeps that shape - paste the whole link over it.
  // VideoEmbed also still accepts YouTube and Loom URLs.
  { group: "Media", label: "Video", title: "Vimeo (also YouTube / Loom) - paste the whole share link, access hash and all",
    build: (s) => ({ text: `![${s || "Walkthrough"}](https://vimeo.com/VIDEO_ID/ACCESS_HASH)\n\n` }) },
  // The caption row matches the Welcome page's: the Engine puts the
  // same lucide video icon in front of it when the class is present.
  { group: "Media", label: "Video — with caption", title: "Vimeo video with a captioned row underneath, matching the Welcome page",
    build: (s) => ({ text: `<figure>\n\n![${s || "Walkthrough"}](https://vimeo.com/VIDEO_ID/ACCESS_HASH)\n\n<figcaption class="pcm-video-caption">Watch: what this lab builds</figcaption>\n\n</figure>\n\n` }) },
  // A walkthrough not recorded yet (COURSE-STANDARD 3.5): the caption row
  // alone, so the page shows the video icon and "Walkthrough: coming soon",
  // never a broken player. Recording it later is one line - the video,
  // above the caption, as Video — with caption writes it.
  { group: "Media", label: "Walkthrough placeholder", title: "A walkthrough still to record: the video icon and \"Walkthrough: coming soon\"",
    build: () => ({ text: WALKTHROUGH_PLACEHOLDER }) },
  // The interactive walkthrough's placeholder (COURSE-STANDARD 3.5): the
  // figure Media Studio's Export to course fills with the embedded player,
  // with only its caption until then. Below the video figure when both exist.
  { group: "Media", label: "Interactive walkthrough placeholder", title: "An interactive walkthrough still to record: \"Interactive walkthrough: coming soon\" (Media Studio's Export to course fills it)",
    build: () => ({ text: INTERACTIVE_WALKTHROUGH_PLACEHOLDER }) },
  // PDF last: it is Media, but it is neither an image nor a video, and
  // it used to sit after the whole Block group - so it arrived at the
  // end of the menu by accident rather than by intent.
  { group: "Media", label: "PDF", title: "Embed a PDF from the lab's files/ folder",
    build: (s) => ({ text: `![${/^\S+\.pdf$/i.test(s.trim()) ? "Reference sheet" : (s || "Reference sheet")}](${/^\S+\.pdf$/i.test(s.trim()) ? s.trim() : "files/example.pdf"})\n\n` }) },

  // ── Code ──
  // One entry per language in the shared registry, so the menu can only
  // ever write a fence the Engine highlights; codeLanguages.test.ts
  // holds the two together. Selected text becomes the body.
  ...CODE_LANGUAGES.map((l): Block => ({
    group: "Code", label: l.label, title: `Fenced ${l.badge} code block with a copy button`,
    build: (s) => ({ text: codeFence(l, s) }),
  })),

  // ── Block ──
  { group: "Block", label: "Tabs", title: "Interactive tab widget - name the tabs", dialog: "tabs",
    build: () => ({ text: "::: tabs\n\n### Windows\n\nWindows steps.\n\n### macOS / Linux\n\nUnix steps.\n\n:::\n\n" }) },
  { group: "Block", label: "Table", title: "Markdown table - choose its shape", dialog: "table",
    build: () => ({ text: `| Column | Column |\n| ------ | ------ |\n| Value  | Value  |\n\n` }) },
  // Re-pads the table the caret is in. Authors maintain tables by hand
  // once they exist, and a widened cell knocks every row out of line.
  { group: "Block", label: "Tidy table", title: "Re-align the table the cursor is in", dialog: "tidy",
    build: () => ({ text: "" }) },
  { group: "Block", label: "Link", title: "Hyperlink",
    build: (s) => ({ text: `[${s || "link text"}](https://docs.pentaho.com)` }) },
  { group: "Block", label: "Divider", title: "Horizontal rule / section break",
    build: () => ({ text: `\n---\n\n` }) },
  { group: "Block", label: "Collapsible", title: "Fold a long aside away behind a one-line summary",
    build: (s) => ({ text: `<details>\n<summary>Show the details</summary>\n\n${s || "The long version, folded away until asked for."}\n\n</details>\n\n` }) },

  // ── Text (inline emphasis + alignment) ──
  // Semantic, not decorative: each maps to a theme token, so the same
  // markup reads correctly in light and dark and stays consistent across
  // courses. Authors get no raw colour or size - a hard-coded colour
  // breaks one theme, and a font size invites a fake heading, which
  // silently drops the step out of progress tracking.
  { group: "Text", label: "Highlight", title: "Mark a value the learner must not miss",
    build: (s) => ({ text: `<span class="pcm-mark">${s || "the exact value"}</span>` }) },
  { group: "Text", label: "Muted", title: "De-emphasise an aside",
    build: (s) => ({ text: `<span class="pcm-dim">${s || "less important detail"}</span>` }) },
  { group: "Text", label: "Attention", title: "Flag something inline that matters",
    build: (s) => ({ text: `<span class="pcm-attn">${s || "do not skip this"}</span>` }) },
  // Blank lines inside the wrapper are load-bearing, as with the images.
  // Left is here despite being the default: it is what takes a paragraph
  // back OUT of a centred or right-aligned wrapper, and an author who
  // has just used one of those two looks for its opposite in the same
  // menu rather than deleting markup by hand.
  { group: "Text", label: "Left-aligned", title: "Left-align a paragraph",
    build: (s) => ({ text: `<div align="left">\n\n${s || "Left-aligned text."}\n\n</div>\n\n` }) },
  { group: "Text", label: "Centred", title: "Centre a paragraph",
    build: (s) => ({ text: `<div align="center">\n\n${s || "Centred text."}\n\n</div>\n\n` }) },
  { group: "Text", label: "Right-aligned", title: "Right-align a paragraph",
    build: (s) => ({ text: `<div align="right">\n\n${s || "Right-aligned text."}\n\n</div>\n\n` }) },

  // ── Pentaho ──
  { group: "Pentaho", label: "Open in PDI", title: "Button that opens a file in Spoon",
    build: () => ({ text: `<button data-launch="spoon" data-path="files/example.ktr">Open in Pentaho Data Integration</button>\n\n` }) },
  // A button that opens a web page (EMQX Dashboard, Keycloak, PUC) in the
  // learner's browser. The address lives in course.json `launchers`, so
  // the dialog saves it there and the guide names only its key.
  { group: "Pentaho", label: "Web link button", title: "Button that opens a web page, e.g. EMQX Dashboard at http://localhost:18083", dialog: "link",
    build: () => ({ text: `<button data-launch="emqx-dashboard">Open EMQX Dashboard</button>

` }) },
  { group: "Pentaho", label: "View graph", title: "Button that opens the flowchart viewer",
    build: () => ({ text: `<button data-graph="files/example.ktr">View graph</button>\n\n` }) },
  // The live prerequisite panel. Its spelling is the whole point of
  // having a button: the attribute value picks the profile, and a typo
  // silently renders the full check instead of the course's own.
  { group: "Pentaho", label: "Env check — full", title: "Prerequisite panel: every check, including the containers",
    build: () => ({ text: `<div data-env-check=""></div>\n\n` }) },
  { group: "Pentaho", label: "Env check — try-it lab", title: "Prerequisite panel: containers + MySQL + PDI + Ollama (the 2-hour lab)",
    build: () => ({ text: `<div data-env-check="tryit"></div>\n\n` }) },
  { group: "Pentaho", label: "Env check — server", title: "Prerequisite panel: Pentaho Server + sample data only (BA/CT/ME/SW)",
    build: () => ({ text: `<div data-env-check="server"></div>\n\n` }) },
  { group: "Pentaho", label: "Env check — AI", title: "Prerequisite panel: PDI + Ollama + Python + the AI lab services",
    build: () => ({ text: `<div data-env-check="ai"></div>\n\n` }) },
  { group: "Pentaho", label: "Env check — streaming", title: "Prerequisite panel: everything plus the MQTT/AMQP brokers",
    build: () => ({ text: `<div data-env-check="streaming"></div>\n\n` }) },
  // The sidebar's own marks, inline in a sentence that explains the
  // sidebar. The Engine draws the very components its sidebar draws
  // (sidebarIcons.tsx over there), so these never drift the way 📄 and
  // 🧪 did - emoji are the system font's drawings, not the app's.
  { group: "Pentaho", label: "Icon — overview page", title: "The sidebar's overview-page icon, inline in the text",
    build: () => ({ text: `<span data-icon="page"></span>` }) },
  { group: "Pentaho", label: "Icon — workshop", title: "The sidebar's workshop icon, inline in the text",
    build: () => ({ text: `<span data-icon="workshop"></span>` }) },
  { group: "Pentaho", label: "Icon — video badge", title: "The sidebar's \"includes a video\" badge, inline in the text",
    build: () => ({ text: `<span data-icon="video"></span>` }) },

  // ── Standalone (inline) ──
  { group: "", label: "＋ Glossary", title: "Inline glossary term (add a glossary.json entry)",
    build: (s) => ({ text: `<dfn>${s || "term"}</dfn>` }) },
];

const GROUP_ORDER = ["Heading", "Callout", "List", "Text", "Media", "Code", "Block", "Pentaho"];

export function Toolbar({ textarea, value, onChange, pages = [], currentSlug, platform, course }: ToolbarProps) {
  const [dialog, setDialog] = useState<"table" | "tabs" | "callout" | "link" | null>(null);
  const [palette, setPalette] = useState(false);
  // Recomputed on every keystroke. A guide is a few hundred lines, so
  // one pass over it costs nothing next to React's own render.
  const outline = outlineOf(value);
  const tabs = tabsInBody(value);
  const linkablePages = pages.filter((p) => p.slug !== currentSlug);

  // Every place a nav button can send the reader, in document order:
  // the guide's headings and its tabs, merged. The heading anchor is
  // the ENGINE's own function, imported rather than mirrored.
  const navTargets = useMemo(() => {
    const fromHeadings = outlineOf(value).map((h) => ({
      kind: "heading" as const, label: h.text, anchor: headingAnchorId(h.text), line: h.line + 1,
    }));
    const fromTabs = tabs.map((t) => ({
      kind: "tab" as const, label: t.title, anchor: t.slug, line: t.line,
    }));
    return [...fromHeadings, ...fromTabs].sort((a, b) => a.line - b.line);
  }, [value, tabs]);

  /** Colour the selection, or strip its colour when `name` is null.
   *  Nothing selected is a no-op with a reason: colouring the caret
   *  would insert an empty span the author cannot see and would then
   *  type outside of. */
  function colourSelection(name: string | null) {
    if (!textarea) return;
    const { selectionStart: s, selectionEnd: e } = textarea;
    if (s === e) {
      window.alert('Select the words you want to colour first.');
      return;
    }
    const out = applyColour(value, s, e, name);
    onChange(out.text);
    restoreCaret(textarea, out.start, out.end);
  }


  // Jump to a heading. A textarea has no per-line geometry, so the
  // scroll position is computed from the line number and the computed
  // line-height; selecting the heading line is what actually anchors
  // the caret, the scroll just puts it in view.
  function jumpTo(offset: number, line: number, length: number) {
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(offset, offset + length);
    const lh = parseFloat(window.getComputedStyle(textarea).lineHeight);
    if (Number.isFinite(lh) && lh > 0) {
      textarea.scrollTop = scrollTopForLine(line, lh);
    }
  }

  /** Whatever is selected right now, for a dialog to start from. */
  function selectionText(): string {
    const start = textarea?.selectionStart ?? 0;
    const end = textarea?.selectionEnd ?? 0;
    return value.slice(start, end);
  }

  /** Drop markdown in at the caret, replacing any selection. */
  function insertText(text: string) {
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    const caret = start + text.length;
    onChange(next);
    restoreCaret(textarea, caret);
  }

  /** Re-pad the table the caret sits in. Does nothing, loudly enough to
   *  notice, when the caret is not in one. */
  function tidyTable() {
    const caret = textarea?.selectionStart ?? 0;
    const out = tidyTableAt(value, caret);
    if (!out) {
      window.alert("Put the cursor inside a table first.");
      return;
    }
    onChange(out.text);
    restoreCaret(textarea, out.start, out.end);
  }
  function insert(block: Block) {
    if (block.dialog === "tidy") { tidyTable(); return; }
    if (block.dialog) { setDialog(block.dialog); return; }
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const sel = value.slice(start, end);
    const { text } = block.build(sel);
    const next = value.slice(0, start) + text + value.slice(end);
    // With nothing selected the block carries its sample body; select
    // that so the author types straight over it. With a selection the
    // block wrapped real text, so the caret goes after the block.
    const range = sel ? null : placeholderRange(block.build, text);
    const selStart = range ? start + range[0] : start + text.length;
    const selEnd = range ? start + range[1] : selStart;
    onChange(next);
    restoreCaret(textarea, selStart, selEnd);
  }

  // Inline formatting wraps the SELECTION, so it goes through
  // toggleWrap rather than the insert path, which replaces it.
  function format(marker: string) {
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const next = toggleWrap({ text: value, start, end }, marker);
    onChange(next.text, next.end);
    restoreCaret(textarea, next.start, next.end);
  }

  const byGroup = (g: string) => BLOCKS.filter((b) => b.group === g);
  const standalone = BLOCKS.filter((b) => b.group === "");

  // Every block, as a palette command. Built from the same BLOCKS array
  // and routed through the same insert(), so the palette can never offer
  // something the menus do not, or insert it differently — two lists of
  // the same thing is how the Callout menu ended up missing a kind the
  // Engine had supported all along.
  const commands: Command[] = useMemo(
    () => BLOCKS.map((b) => ({
      id: `${b.group}:${b.label}`,
      label: b.label,
      group: b.group || "Insert",
      title: b.title,
      run: () => insert(b),
    })),
    // `insert` closes over the live body and caret, so the commands have
    // to be rebuilt when either moves; otherwise the palette inserts
    // into a stale copy of the lab.
    [value, textarea],
  );

  // Ctrl/Cmd+/ and Ctrl/Cmd+Shift+P, the two bindings people already
  // have in their fingers from editors that have one of these.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key === "/" || (e.shiftKey && e.key.toLowerCase() === "p")) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
    <div className="author-toolbar">
      <span className="author-toolbar-label">Go to</span>
      <Menu
        label="Outline"
        title="Jump to a heading in this lab"
        disabled={outline.length === 0}
        items={outline.map((h) => ({
          label: `${"  ".repeat(Math.max(0, h.level - 1))}${h.text}`,
          title: `Line ${h.line + 1}`,
          onSelect: () => jumpTo(h.offset, h.line, h.text.length + h.level + 1),
        }))}
      />
      {/* Linking to a tab is an INSERT, but it belongs beside Outline
          rather than in the Block menu with the plain Link: both answer
          "where in this guide", and both need the guide read to build
          their list. Offering the tabs by name is the point - the anchor
          is derived from the title, and an author guessing the slug
          finds out whether they guessed right at review time. */}
      <Menu
        label="Link to tab"
        title={
          tabs.length
            ? "Insert a link to one of this lab's tabs"
            : "This lab has no ::: tabs blocks to link to"
        }
        disabled={tabs.length === 0}
        items={tabs.map((t) => ({
          label: t.title,
          title: `Writes [${t.title}](#${t.slug}) — line ${t.line}`,
          onSelect: () => insertText(tabLink(t)),
        }))}
      />
      {/* Another page of the course, by title. The path is the
          Engine's rule (pageLinkMarkdown, through @app) - the same
          module the learner app uses to follow the link - so an author
          never types `../03-x/guide.md` and finds out at review time
          whether the slug was right. A selection becomes the link text. */}
      <Menu
        label="Link to page"
        title={
          linkablePages.length
            ? "Insert a link to another page of this course (selected text becomes the link text)"
            : "This course has no other pages to link to yet"
        }
        disabled={linkablePages.length === 0}
        items={linkablePages.map((p) => ({
          id: p.slug,
          label: `${"  ".repeat(p.depth)}${p.title}`,
          title: `Writes a link to ../${p.slug}/guide.md`,
          onSelect: () => insertText(pageLinkFor(p, selectionText())),
        }))}
      />
      {/* Nav buttons. Every jump target in the guide, in one list -
          headings and tabs - because "where can I send the reader" is
          one question and splitting it across two menus makes the author
          remember which kind a section is. Writes an anchor wearing
          pcm-btn: a bare <button> in a guide renders and does nothing,
          which is the trap of writing one by hand. */}
      <Menu
        label="Nav button"
        title={
          navTargets.length
            ? "Insert a button that jumps to a heading or tab in this lab"
            : "This lab has no headings or tabs to jump to yet"
        }
        disabled={navTargets.length === 0}
        items={navTargets.map((t) => ({
          id: `${t.kind}:${t.anchor}`,
          label: `${t.kind === "tab" ? "▸ " : ""}${t.label}`,
          title: `Writes a button linking to #${t.anchor}`,
          onSelect: () => insertText(navButton(t.label, t.anchor)),
        }))}
      />
      </div>

      {/* Three rows, one question each: GO TO is navigation, FORMAT
          acts on the selection, INSERT adds something new. They were
          one scrolling row, so whichever you wanted was often past the
          right-hand edge. Each row still refuses to WRAP - free
          wrapping is what once stacked these into six rows and ate
          249px above the textarea. */}
      <div className="author-toolbar">
      <span className="author-toolbar-label">Format</span>
      {FORMATS.map((f) => (
        <button
          key={f.marker}
          type="button"
          className={`author-toolbar-btn author-toolbar-fmt ${f.cls}`}
          title={f.title}
          onMouseDown={(e) => e.preventDefault()} /* keep the selection */
          onClick={() => format(f.marker)}
        >
          {f.label}
        </button>
      ))}
      {/* Colour sits with bold and italic because it is the same kind of
          thing: a property of the selected words, not a block to insert.
          The swatches are the Engine's registry, so the palette cannot
          offer a colour the stylesheet does not define. */}
      <Menu
        label="🎨 Colour"
        tone="text"
        title="Colour the selected text. Each swatch is a theme token, so it stays legible in both the light and dark guide themes"
        items={[
          ...TEXT_COLOURS.map((c) => ({
            id: c.name,
            label: (
              <span className="author-swatch-row">
                <span className="author-swatch" style={{ background: c.swatch }} aria-hidden />
                {c.label}
              </span>
            ),
            title: c.use,
            onSelect: () => colourSelection(c.name),
          })),
          {
            id: "none",
            label: (
              <span className="author-swatch-row">
                <span className="author-swatch is-none" aria-hidden />
                None — remove colour
              </span>
            ),
            title: "Strip the colour from the selected text, leaving the words",
            onSelect: () => colourSelection(null),
          },
        ]}
      />
      </div>

      {/* INSERT gets its own row. The first row is about the text you
          already have - where to go, and how to format the selection -
          and this one is about adding something new. They were one
          scrolling row, which meant the insert menus were often off the
          right-hand edge until you scrolled the toolbar to find them.
          Still one non-wrapping row EACH: wrapping freely is what once
          stacked these into six rows and ate 249px above the textarea. */}
      <div className="author-toolbar">
      <span className="author-toolbar-label">Insert</span>
      {GROUP_ORDER.map((group) => (
        <Menu
          key={group}
          label={group}
          tone={group.toLowerCase()}
          title={`Insert a ${group.toLowerCase()} block`}
          items={byGroup(group).map((b) => ({
            label: b.label,
            title: b.title,
            onSelect: () => insert(b),
          }))}
        />
      ))}
      {standalone.map((b) => (
        <button
          key={b.label}
          type="button"
          className="author-toolbar-btn"
          title={b.title}
          onClick={() => insert(b)}
        >
          {b.label}
        </button>
      ))}
      {palette && (
        <CommandPalette commands={commands} onClose={() => setPalette(false)} />
      )}
      {dialog === "table" && (
        <TableModal onInsert={insertText} onClose={() => setDialog(null)} />
      )}
      {dialog === "tabs" && (
        <TabsModal onInsert={insertText} onClose={() => setDialog(null)} windowsOnly={platform === "windows11"} />
      )}
      {dialog === "link" && course && (
        <LinkButtonModal course={course} onInsert={insertText} onClose={() => setDialog(null)} />
      )}
      {dialog === "callout" && (
        <CalloutModal
          initialBody={selectionText()}
          onInsert={insertText}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
    </>
  );
}
