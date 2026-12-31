import { describe, it, expect } from "vitest";

import {
  addFindings, authoringNote, blockedFrom, blockedStatus, overrides, overrodeNote,
  PublishBlocked, unsentNote, type StaleFinding,
} from "./publishGuard";

// The 409 detail the backend sent for the 2026-12-11 replay
// (api/test_publish_guard.py), trimmed to two findings.
const DETAIL = {
  message: "Not published: developer-ai-specialty may be going out from a copy older than the published one.",
  stale: [
    { kind: "version", message: "This copy is version 0.1.13, but version 0.1.14 is already published." },
    { kind: "lineage", message: "2 published files ...", files: ["exam.json", "_assets/images/diagram.svg"] },
  ],
};

describe("the publish guard's refusal", () => {
  it("is read from the guard's 409", () => {
    const b = blockedFrom(409, DETAIL);
    expect(b).toBeInstanceOf(PublishBlocked);
    expect(b!.message).toBe(DETAIL.message);
    expect(b!.findings.map((f) => f.kind)).toEqual(["version", "lineage"]);
    expect(b!.findings[1].files).toEqual(["exam.json", "_assets/images/diagram.svg"]);
  });

  it("is not confused with any other answer", () => {
    expect(blockedFrom(200, DETAIL)).toBeNull();
    expect(blockedFrom(502, DETAIL)).toBeNull();
    // A lab save conflict is also a 409, with a sentence for a detail.
    expect(blockedFrom(409, "The guide changed on disk since you opened it.")).toBeNull();
    expect(blockedFrom(409, { stale: [] })).toBeNull();
    expect(blockedFrom(409, null)).toBeNull();
  });

  it("names every reason on the status line, and how to override", () => {
    const s = blockedStatus(DETAIL.stale as never);
    expect(s.startsWith("⚠")).toBe(true); // the status bar's warn tone
    expect(s).toContain("• This copy is version 0.1.13, but version 0.1.14 is already published.");
    expect(s).toContain("• 2 published files ...");
    expect(s).toContain("Publish anyway");
  });

  it("says when a publish went past it", () => {
    expect(overrodeNote(["version", "branch"])).toBe("published anyway past: version, branch");
    expect(overrodeNote([])).toBe("");
    expect(overrodeNote(undefined)).toBe("");
  });
});

describe("saves that have not reached GitHub", () => {
  const UNSENT: StaleFinding = { kind: "unsent", message: "2 saves are on this computer. Press Pull." };
  const OLD: StaleFinding = { kind: "version", message: "This copy is version 0.1.13." };

  it("does not call the copy old when only the push failed", () => {
    const s = blockedStatus([UNSENT]);
    expect(s).toContain("your saves have not reached GitHub");
    expect(s).toContain("Press Pull");
    expect(s).not.toContain("older");
  });

  it("sends a yes only to the questions that were shown", () => {
    expect(overrides(null)).toEqual({ force: false, unsent: false });
    expect(overrides([UNSENT])).toEqual({ force: false, unsent: true });
    expect(overrides([OLD])).toEqual({ force: true, unsent: false });
  });

  it("keeps the first yes when the second question comes", () => {
    // Guard, then push: without this the two would refuse in turn for ever.
    const both = addFindings([OLD], [UNSENT]);
    expect(overrides(both)).toEqual({ force: true, unsent: true });
    expect(addFindings(both, [UNSENT])).toHaveLength(2);
    expect(addFindings(null, [OLD])).toEqual([OLD]);
  });

  it("says what was sent, and what was not", () => {
    expect(authoringNote({ committed: false, sent: 5, unsent: 0 })).toBe("5 earlier saves sent to GitHub");
    expect(authoringNote({ committed: false, sent: 0, unsent: 0 })).toBe("authoring clean");
    expect(authoringNote({ committed: false, sent: 0, unsent: 2 })).not.toContain("clean");
    expect(unsentNote({ unsent: 1, reason: "Press Pull." })).toBe("1 save has not reached GitHub. Press Pull.");
    expect(unsentNote({ unsent: 0 })).toBe("");
    expect(unsentNote(null)).toBe("");
  });
});
