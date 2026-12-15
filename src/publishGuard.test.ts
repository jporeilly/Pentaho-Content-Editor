import { describe, it, expect } from "vitest";

import { blockedFrom, blockedStatus, overrodeNote, PublishBlocked } from "./publishGuard";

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
