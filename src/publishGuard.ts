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
//
// `unsent` is the odd one out: the copy is fine, but its commits could not
// be pushed to the Content Manager's repository, so the work is on this
// machine only (2026-12-31: five saves, and Publish said nothing). It
// takes its own yes - `publishUnsent`, not `force`.

export type StaleKind = "version" | "branch" | "behind" | "lineage" | "unchecked" | "unsent";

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

/** What a refused publish is about, in one line. */
export function blockedHeading(findings: StaleFinding[]): string {
  return findings.length > 0 && findings.every((f) => f.kind === "unsent")
    ? "Not published: your saves have not reached GitHub."
    : "Not published: this copy may be older than the published course.";
}

/** What the next press of "Publish anyway" says yes to: exactly the
 *  questions the author has been shown, and nothing else. */
export function overrides(findings: StaleFinding[] | null): { force: boolean; unsent: boolean } {
  return {
    force: !!findings?.some((f) => f.kind !== "unsent"),
    unsent: !!findings?.some((f) => f.kind === "unsent"),
  };
}

/** A second refusal after an override adds to the first. The guard runs
 *  before the push, so dropping its findings here would ask the same two
 *  questions in turn for ever. */
export function addFindings(prev: StaleFinding[] | null, next: StaleFinding[]): StaleFinding[] {
  const fresh = new Set(next.map((f) => f.kind));
  return [...(prev ?? []).filter((f) => !fresh.has(f.kind)), ...next];
}

/** The status-line part about the Content Manager's own repository. */
export function authoringNote(
  a: { committed: boolean; commit?: string; sent?: number; unsent?: number } | null | undefined,
): string {
  if (!a) return "";
  if (a.committed) return `authoring ${String(a.commit).slice(0, 7)}`;
  if (a.unsent) return "authoring not sent";
  if (a.sent) return `${a.sent} earlier save${a.sent === 1 ? "" : "s"} sent to GitHub`;
  return "authoring clean";
}

/** Said after a publish whose saves are still on this machine only. */
export function unsentNote(a: { unsent?: number; reason?: string } | null | undefined): string {
  if (!a?.unsent) return "";
  return `${a.unsent} save${a.unsent === 1 ? " has" : "s have"} not reached GitHub. ${a.reason ?? ""}`.trim();
}

/** The status-line text for a refused publish: every reason, one per line. */
export function blockedStatus(findings: StaleFinding[]): string {
  return [
    `⚠ ${blockedHeading(findings)}`,
    ...findings.map((f) => `• ${f.message}`),
    "Press ⚠ Publish anyway to publish it regardless.",
  ].join("\n");
}

/** Said after a publish that went through on the override. */
export function overrodeNote(kinds: string[] | undefined): string {
  return kinds?.length ? `published anyway past: ${kinds.join(", ")}` : "";
}
