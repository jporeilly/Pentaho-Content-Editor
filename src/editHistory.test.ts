import { describe, expect, it } from "vitest";

import { changeEnd, COALESCE_MS, EditHistory, historyKey, MAX_HISTORY } from "./editHistory";

const T = 1_000_000;

describe("what one step is", () => {
  it("takes back a run of typing in one go", () => {
    const h = new EditHistory();
    h.record("", T);
    h.record("a", T + 100);
    h.record("ab", T + 200);
    expect(h.undo("abc")).toBe("");
    expect(h.canUndo).toBe(false);
  });

  it("starts a new step after a pause", () => {
    const h = new EditHistory();
    h.record("", T);
    h.record("a", T + COALESCE_MS + 1);
    expect(h.undo("ab")).toBe("a");
    expect(h.undo("a")).toBe("");
  });

  it("keeps a toolbar insert apart from the typing either side of it", () => {
    const h = new EditHistory();
    h.record("", T);
    h.record("a", T + 50, true);
    h.record("a[note]", T + 100);
    expect(h.undo("a[note]b")).toBe("a[note]");
    expect(h.undo("a[note]")).toBe("a");
    expect(h.undo("a")).toBe("");
  });
});

describe("redo", () => {
  it("goes forward through everything that was undone, in order", () => {
    const h = new EditHistory();
    h.record("one", T, true);
    h.record("two", T, true);
    expect(h.undo("three")).toBe("two");
    expect(h.undo("two")).toBe("one");
    expect(h.redo("one")).toBe("two");
    expect(h.redo("two")).toBe("three");
    expect(h.redo("three")).toBeNull();
    expect(h.undo("three")).toBe("two");
  });

  it("is gone once something new is typed", () => {
    const h = new EditHistory();
    h.record("one", T);
    h.undo("two");
    expect(h.canRedo).toBe(true);
    h.record("one", T + 10);
    expect(h.canRedo).toBe(false);
  });

  it("does not join new typing to the step before the undo", () => {
    const h = new EditHistory();
    h.record("", T);
    h.record("a", T + COALESCE_MS + 1);
    h.undo("ab");
    h.record("a", T + COALESCE_MS + 2);
    expect(h.undo("ax")).toBe("a");
  });
});

it("forgets both directions when it is cleared", () => {
  const h = new EditHistory();
  h.record("one", T, true);
  h.record("two", T, true);
  h.undo("three");
  h.clear();
  expect([h.canUndo, h.canRedo, h.undo("x"), h.redo("x")]).toEqual([false, false, null, null]);
});

it("keeps no more than the limit", () => {
  const h = new EditHistory();
  for (let i = 0; i < MAX_HISTORY + 5; i++) h.record(String(i), T, true);
  let steps = 0;
  while (h.undo("x") !== null) steps++;
  expect(steps).toBe(MAX_HISTORY);
});

describe("where the caret goes", () => {
  it("lands after the text that came back, or where text went", () => {
    expect(changeEnd("ac", "abc")).toBe(2);
    expect(changeEnd("abc", "ac")).toBe(1);
    expect(changeEnd("same", "same")).toBe(4);
    expect(changeEnd("", "new")).toBe(3);
  });

  it("copes with repeated letters", () => {
    expect(changeEnd("aa", "aaa")).toBe(3);
    expect(changeEnd("aaa", "aa")).toBe(2);
  });
});

describe("the keys", () => {
  const key = (k: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", boolean>> = { ctrlKey: true }) =>
    historyKey({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

  it("undoes on Ctrl+Z and redoes on Ctrl+Y or Ctrl+Shift+Z", () => {
    expect(key("z")).toBe("undo");
    expect(key("z", { metaKey: true })).toBe("undo");
    expect(key("y")).toBe("redo");
    expect(key("Z", { ctrlKey: true, shiftKey: true })).toBe("redo");
  });

  it("leaves plain letters and other shortcuts alone", () => {
    expect(key("z", {})).toBeNull();
    expect(key("s")).toBeNull();
    // AltGr arrives as Ctrl+Alt, and types a letter on some keyboards.
    expect(key("z", { ctrlKey: true, altKey: true })).toBeNull();
  });
});
