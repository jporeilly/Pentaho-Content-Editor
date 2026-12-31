// @vitest-environment jsdom
//
// Undo and redo through the real lesson hooks: what the buttons are told,
// what an AI rewrite leaves behind, and which key presses are the lesson's.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let answer: (v: { text: string; sources: never[] }) => void = () => {};

vi.mock("./api", () => ({
  api: {
    getLab: vi.fn((_c: string, lab: string) =>
      Promise.resolve({ body: `text of ${lab}`, bodyHash: "h", manifest: {} })),
    rewrite: vi.fn(() => new Promise((r) => { answer = r; })),
    assetBaseUrl: vi.fn(() => ""),
  },
}));

import { isForLesson } from "./editHistory";
import { useAi, useLab } from "./hooks";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let lab: ReturnType<typeof useLab>;
let ai: ReturnType<typeof useAi>;
let status = "";
const setStatus = (s: string) => { status = s; };

function Harness({ slug }: { slug: string }) {
  lab = useLab("course", slug, setStatus);
  ai = useAi({ course: "course", lab: slug, setStatus, ...lab });
  return <textarea ref={lab.textareaRef} value={lab.body} onChange={() => {}} />;
}
const show = (slug: string) => act(async () => { root.render(<Harness slug={slug} />); });

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await show("one");
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

it("tells the buttons when there is something to undo or redo", () => {
  expect([lab.body, lab.canUndo, lab.canRedo]).toEqual(["text of one", false, false]);
  act(() => lab.onBodyChange("changed", undefined, true));
  expect([lab.canUndo, lab.canRedo]).toEqual([true, false]);
  act(() => { lab.stepHistory("undo"); });
  expect([lab.body, lab.canUndo, lab.canRedo]).toEqual(["text of one", false, true]);
  act(() => { lab.stepHistory("redo"); });
  expect([lab.body, lab.canUndo, lab.canRedo]).toEqual(["changed", true, false]);
  expect(lab.dirty).toBe(true);
});

it("never carries one lesson's history into the next", async () => {
  act(() => lab.onBodyChange("changed", undefined, true));
  await show("two");
  expect([lab.body, lab.canUndo, lab.canRedo]).toEqual(["text of two", false, false]);
  let moved = true;
  act(() => { moved = lab.stepHistory("undo"); });
  expect([moved, lab.body]).toEqual([false, "text of two"]);
});

it("undoes and redoes an AI rewrite as one step", async () => {
  act(() => lab.onBodyChange("my words here", undefined, true));
  let done: Promise<void>;
  act(() => { done = ai.rewriteRange(3, 8); });
  await act(async () => { answer({ text: "prose", sources: [] }); await done; });
  expect(lab.body).toBe("my prose here");
  expect(lab.lastRewrite).not.toBeNull();
  act(() => { lab.stepHistory("undo"); });
  expect([lab.body, lab.lastRewrite]).toEqual(["my words here", null]);
  act(() => { lab.stepHistory("redo"); });
  expect(lab.body).toBe("my prose here");
});

it("does not put a late rewrite into another lesson", async () => {
  let done: Promise<void>;
  act(() => { done = ai.rewriteRange(0, 4); });
  await show("two");
  await act(async () => { answer({ text: "prose", sources: [] }); await done; });
  expect(lab.body).toBe("text of two");
  expect(status).toMatch(/not applied/);
});

it("leaves the keys alone in any other box", () => {
  const lesson = lab.textareaRef.current;
  const find = document.createElement("input");
  const button = document.createElement("button");
  const modal = document.createElement("div");
  modal.className = "author-modal";
  const inModal = document.createElement("button");
  modal.appendChild(inModal);
  document.body.append(find, button, modal);
  expect(isForLesson(lesson, lesson)).toBe(true);
  expect(isForLesson(button, lesson)).toBe(true);
  expect(isForLesson(document.body, lesson)).toBe(true);
  expect(isForLesson(find, lesson)).toBe(false);
  expect(isForLesson(inModal, lesson)).toBe(false);
  expect(isForLesson(document.body, null)).toBe(false);
  find.remove(); button.remove(); modal.remove();
});
