// What Publish says when the copy it would publish may be stale.
//
// The backend (api/publish_guard.py) refuses a publish with 409 when the
// Content Manager checkout looks older than, or apart from, what is
// already in Pentaho-Courses: a lower course version, a branch other than
// main, commits on origin/main it lacks, or published files whose content
// it has never had. That is what let a PR-branch checkout roll
// developer-ai-specialty back from 0.1.14 to 0.1.13 on 2026-12-11.
//
// Blocking is the default, so the override has to be a deliberate second
// act, the same shape as Save's 409: the refusal names every reason, the
// button turns into "Publish anyway", and only that click sends `force`.

export type StaleKind = "version" | "branch" | "behind" | "lineage" | "unchecked";

export interface StaleFinding {
  kind: StaleKind;
  message: string;
  /** Course-relative files, for `lineage`. */
  files?: string[];
}

/** Thrown by api.publishCourse when the guard refused the publish. */
export class PublishBlocked extends Error {
  readonly findings: StaleFinding[];
  constructor(message: string, findings: StaleFinding[]) {
    super(message);
    this.name = "PublishBlocked";
    this.findings = findings;
  }
}

/** The guard's 409 detail, or null for any other answer (a lab's save
 *  conflict is a 409 too, and carries prose, not findings). */
export function blockedFrom(status: number, detail: unknown): PublishBlocked | null {
  if (status !== 409 || !detail || typeof detail !== "object") return null;
  const d = detail as { message?: unknown; stale?: unknown };
  if (!Array.isArray(d.stale) || d.stale.length === 0) return null;
  const findings = d.stale.filter(
    (f): f is StaleFinding => !!f && typeof f === "object" && typeof (f as StaleFinding).message === "string",
  );
  if (!findings.length) return null;
  const message = typeof d.message === "string" ? d.message : findings.map((f) => f.message).join(" ");
  return new PublishBlocked(message, findings);
}

/** The status-line text for a refused publish: every reason, one per line. */
export function blockedStatus(findings: StaleFinding[]): string {
  return [
    "⚠ Not published: this copy may be older than the published course.",
    ...findings.map((f) => `• ${f.message}`),
    "Press ⚠ Publish anyway to publish it regardless.",
  ].join("\n");
}

/** Said after a publish that went through on the override. */
export function overrodeNote(kinds: string[] | undefined): string {
  return kinds?.length ? `published anyway past: ${kinds.join(", ")}` : "";
}
