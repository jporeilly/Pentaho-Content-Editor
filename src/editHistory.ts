// Undo and redo for the lesson text.
//
// The browser cannot do this here (see useLab in hooks.ts), so the
// editor keeps its own list of what the text was. This file is the list
// and the rules, with no React in it, so the rules can be tested.

/** Typing with no pause longer than this is one step. */
export const COALESCE_MS = 700;
export const MAX_HISTORY = 200;

export class EditHistory {
  private past: string[] = [];
  private future: string[] = [];
  private lastRecord = 0;

  /**
   * Remember `prev`, the text just before a change.
   *
   * A run of typing is one step. A `programmatic` change (a toolbar
   * insert, a colour, an AI rewrite) was one deliberate act, so it is
   * always a step of its own.
   */
  record(prev: string, now: number, programmatic = false): void {
    const sameRun = !programmatic && this.past.length > 0 && now - this.lastRecord < COALESCE_MS;
    if (!sameRun) {
      this.past.push(prev);
      if (this.past.length > MAX_HISTORY) this.past.shift();
    }
    // Typing straight after a deliberate act starts a step of its own:
    // one Undo must not take back the typing and the act together.
    this.lastRecord = programmatic ? 0 : now;
    // A new change makes the undone ones unreachable, as in any editor.
    this.future = [];
  }

  /** The text to go back to, or null when there is nothing left. */
  undo(current: string): string | null {
    return this.step(this.past, this.future, current);
  }

  /** The text to go forward to, or null when nothing was undone. */
  redo(current: string): string | null {
    return this.step(this.future, this.past, current);
  }

  private step(from: string[], to: string[], current: string): string | null {
    const next = from.pop();
    if (next === undefined) return null;
    to.push(current);
    this.lastRecord = 0; // the next keystroke starts a fresh run
    return next;
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.lastRecord = 0;
  }

  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
}

/**
 * Where `to` differs from `from`, as an offset in `to` just after the
 * change. That is where the caret goes, so the author sees what an undo
 * did rather than finding the caret at the end of the lesson.
 */
export function changeEnd(from: string, to: string): number {
  const shorter = Math.min(from.length, to.length);
  let head = 0;
  while (head < shorter && from[head] === to[head]) head++;
  let tail = 0;
  while (tail < shorter - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  return to.length - tail;
}

interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Y and Ctrl/Cmd+Shift+Z both redo. */
export function historyKey(e: KeyLike): "undo" | "redo" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  if (key === "z") return e.shiftKey ? "redo" : "undo";
  if (key === "y" && !e.shiftKey) return "redo";
  return null;
}

/**
 * Is this key press meant for the lesson?
 *
 * Not when the author is in another box (Find, the chat, a dialog):
 * undo there means what they typed there, and changing the lesson behind
 * it would go unnoticed until it was saved.
 */
export function isForLesson(target: EventTarget | null, lesson: Element | null): boolean {
  if (!lesson) return false;
  if (target === lesson) return true;
  const el = target as Element | null;
  if (typeof el?.closest !== "function") return true;
  return !el.closest("input, textarea, select, [contenteditable='true'], .author-modal");
}
