"""Refuse to publish a course from a working copy older than what is out.

Publish replaces the course folder in Pentaho-Courses WHOLESALE with
whatever is on disk in the Content Manager checkout. That is right when
the checkout is the newest copy of the course, and silently destructive
when it is not. Nothing used to ask which it was.

On 2026-12-11 the header's Publish ran from a checkout sitting on a PR
branch. The branch had the owner's new lab times; everything else in it
predated what was already published. Publish took developer-ai-specialty
from 0.1.14 back to 0.1.13, rolled back exam.json and the pictures, and
dropped a diagram (Pentaho-Courses bd7b34e). The next publish, from main,
then overwrote the owner's times in turn, because main had never had them
(d568acf). Both overwrites went through without a word.

So before a publish changes anything, this module asks four questions of
the checkout and the published copy, and names every "yes":

  version   course.json's version is LOWER than the published one.
  branch    the checkout is not on ``main`` (or has no branch at all).
  behind    origin/main has commits to this course the checkout lacks.
  lineage   a published file this publish would overwrite or delete
            holds content this checkout's history has never contained -
            so it came from somewhere else (another branch, a hand fix in
            Pentaho-Courses) and publishing would throw it away.

``lineage`` is the one that answers "is my copy a descendant of what is
published?" without needing a record of which authoring commit each
publish came from: it compares git blob ids. A file I changed on top of
the published version has the published blob somewhere in my history; a
file someone else changed does not. It is the check that would have
caught BOTH overwrites above - the second came from main, up to date,
with a newer version number.

Each finding blocks by default; the caller decides what an override
looks like (routers/publish.py takes ``force``). A check that cannot run
says so as a finding of its own (``unchecked``) rather than passing -
a guard that goes quiet when git hiccups is not a guard.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
from pathlib import Path
from typing import Any, Iterable

import tools

#: The authoring repo's branch that published courses come from.
AUTHORING_BRANCH = "main"
AUTHORING_REMOTE = "origin"

LOCAL_TIMEOUT = 60
FETCH_TIMEOUT = 60

#: How many file names a finding's sentence spells out before "and N more".
_NAMED = 5

_ZERO = re.compile(r"^0+$")


def _git(args: list[str], cwd: Path, timeout: int = LOCAL_TIMEOUT) -> tuple[int, str]:
    """Run git; (returncode, output). Never raises - a failure is a finding."""
    git = tools.git()
    if not git:
        return 127, "git was not found"
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never")
    try:
        proc = subprocess.run(
            [git, "-c", "credential.interactive=false", "-c", "core.longpaths=true", *args],
            cwd=str(cwd), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=timeout, env=env,
        )
    except (OSError, subprocess.TimeoutExpired) as e:
        return 1, str(e)
    if proc.returncode:
        return proc.returncode, (proc.stderr or proc.stdout or "").strip()[-400:]
    return 0, proc.stdout


def _finding(kind: str, message: str, files: list[str] | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {"kind": kind, "message": message}
    if files:
        out["files"] = files
    return out


def _named(paths: list[str]) -> str:
    shown = ", ".join(paths[:_NAMED])
    return shown + (f" and {len(paths) - _NAMED} more" if len(paths) > _NAMED else "")


# ── version ─────────────────────────────────────────────────────────

def _course_version(course_dir: Path) -> str | None:
    try:
        data = json.loads((course_dir / "course.json").read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return None
    v = data.get("version") if isinstance(data, dict) else None
    return v.strip() if isinstance(v, str) and v.strip() else None


def version_key(version: str) -> tuple[int, ...] | None:
    """0.1.9 < 0.1.10 < 0.2 - numeric parts, compared as numbers."""
    parts = re.findall(r"\d+", version)
    return tuple(int(p) for p in parts) if parts else None


def is_older(local: str, published: str) -> bool:
    a, b = version_key(local), version_key(published)
    if a is None or b is None:
        return False
    width = max(len(a), len(b))
    return a + (0,) * (width - len(a)) < b + (0,) * (width - len(b))


def check_version(local: Path, remote: Path) -> list[dict[str, Any]]:
    mine, out = _course_version(local), _course_version(remote)
    if mine and out and is_older(mine, out):
        return [_finding("version", (
            f"This copy is version {mine}, but version {out} is already published. "
            "Publishing would take the course back to an older version."
        ))]
    return []


# ── branch / behind ─────────────────────────────────────────────────

def _has_head(local: Path) -> bool:
    return _git(["rev-parse", "--verify", "-q", "HEAD^{commit}"], local)[0] == 0


def check_branch(local: Path) -> list[dict[str, Any]]:
    rc, out = _git(["symbolic-ref", "-q", "--short", "HEAD"], local)
    branch = out.strip() if rc == 0 else ""
    if branch == AUTHORING_BRANCH:
        return []
    where = f"branch '{branch}'" if branch else "no branch (a detached HEAD)"
    return [_finding("branch", (
        f"The Content Manager checkout is on {where}, not {AUTHORING_BRANCH}. "
        f"Published courses come from {AUTHORING_BRANCH}: merge the work there first, "
        "or everything else this branch is missing goes out with it."
    ))]


def check_behind(local: Path, has_head: bool) -> list[dict[str, Any]]:
    rc, remotes = _git(["remote"], local)
    if rc or AUTHORING_REMOTE not in remotes.split():
        return []  # a local-only checkout has no origin/main to be behind
    rc, out = _git(["fetch", "--quiet", AUTHORING_REMOTE, AUTHORING_BRANCH], local, FETCH_TIMEOUT)
    if rc:
        return [_finding("unchecked", (
            f"Could not fetch {AUTHORING_REMOTE}/{AUTHORING_BRANCH} to check this course is "
            f"current: {out}"
        ))]
    upstream = f"{AUTHORING_REMOTE}/{AUTHORING_BRANCH}"
    span = f"HEAD..{upstream}" if has_head else upstream
    rc, out = _git(["rev-list", span, "--", "."], local)
    if rc:
        return [_finding("unchecked", f"Could not compare this course with {upstream}: {out}")]
    missing = out.split()
    if not missing:
        return []
    _, latest = _git(["log", "-1", "--format=%h %s", missing[0]], local)
    n = len(missing)
    return [_finding("behind", (
        f"{upstream} has {n} commit{'s' if n != 1 else ''} to this course that this checkout "
        f"does not (latest: {latest.strip()}). Pull or merge {AUTHORING_BRANCH} first, "
        "or publishing undoes them."
    ))]


# ── lineage ─────────────────────────────────────────────────────────

def _blob_id(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def _text_variants(path: Path) -> set[str]:
    """Blob ids the same text would have stored with LF or with CRLF.

    The two repos are committed through git's autocrlf on Windows, so the
    stored blobs normally agree; this covers the case where one side was
    committed from a machine that stores CRLF. Binary files: none.
    """
    try:
        data = path.read_bytes()
    except OSError:
        return set()
    if b"\0" in data[:8192]:
        return set()
    lf = data.replace(b"\r\n", b"\n")
    return {_blob_id(lf), _blob_id(lf.replace(b"\n", b"\r\n"))}


def _published_blobs(clone: Path, course: str) -> dict[str, str] | None:
    """Course-relative path -> blob id, as the distribution repo holds it."""
    rc, out = _git(["ls-tree", "-r", "-z", "HEAD", "--", f"{course}/"], clone)
    if rc:
        return None
    prefix = f"{course}/"
    blobs: dict[str, str] = {}
    for entry in out.split("\0"):
        if "\t" not in entry:
            continue
        meta, path = entry.split("\t", 1)
        parts = meta.split()
        if len(parts) == 3 and parts[1] == "blob" and path.startswith(prefix):
            blobs[path[len(prefix):]] = parts[2]
    return blobs


def _history_blobs(local: Path) -> dict[str, set[str]] | None:
    """Course-relative path -> every blob id it has had in HEAD's history.

    One pass of ``git log --raw`` over the course folder: both sides of
    every change, merges diffed against each parent (``-m``) so a blob
    first made while resolving a merge still counts, renames off so a
    path is the path.
    """
    rc, out = _git([
        "log", "-m", "--no-renames", "--raw", "--no-abbrev", "-z",
        "--relative", "--format=", "HEAD", "--", ".",
    ], local)
    if rc:
        return None
    seen: dict[str, set[str]] = {}
    tokens = out.split("\0")
    i = 0
    while i < len(tokens):
        tok = tokens[i].lstrip("\n")
        if tok.startswith(":") and i + 1 < len(tokens):
            parts = tok[1:].split()
            path = tokens[i + 1]
            if len(parts) >= 4:
                ids = seen.setdefault(path, set())
                ids.update(s for s in parts[2:4] if not _ZERO.match(s))
            i += 2
            continue
        i += 1
    return seen


def check_lineage(local: Path, clone: Path, course: str,
                  paths: Iterable[str]) -> list[dict[str, Any]]:
    """Published files ``paths`` would overwrite or delete that this
    checkout's history has never held."""
    paths = sorted(paths)
    if not paths:
        return []
    published = _published_blobs(clone, course)
    history = _history_blobs(local)
    if published is None or history is None:
        return [_finding("unchecked", (
            "Could not read the git history needed to tell whether the published copy "
            "holds changes this checkout does not have."
        ))]
    remote = clone / course
    unseen = []
    for rel in paths:
        ids = _text_variants(remote / rel)
        if rel in published:
            ids.add(published[rel])
        if not ids & history.get(rel, set()):
            unseen.append(rel)
    if not unseen:
        return []
    n = len(unseen)
    return [_finding("lineage", (
        f"{n} published file{'s' if n != 1 else ''} this publish would overwrite or delete "
        f"{'hold' if n != 1 else 'holds'} content this checkout has never had, so "
        f"{'they were' if n != 1 else 'it was'} published from somewhere else: "
        f"{_named(unseen)}. Publishing would throw that work away."
    ), unseen)]


# ── all of it ───────────────────────────────────────────────────────

def stale_findings(local: Path, clone: Path, course: str, diff: dict[str, list[str]],
                   ignored: Iterable[str] = ()) -> list[dict[str, Any]]:
    """Every reason this publish may be going out from a stale copy.

    ``diff`` is publish's added / modified / removed. ``ignored`` are the
    checkout's untracked gitignored files: never in history, so the
    lineage check cannot judge them and leaves them alone.
    """
    findings = check_version(local, clone / course)
    findings += check_branch(local)
    has_head = _has_head(local)
    findings += check_behind(local, has_head)
    if has_head:
        skip = set(ignored)
        touched = [p for p in [*diff.get("modified", []), *diff.get("removed", [])]
                   if p not in skip]
        findings += check_lineage(local, clone, course, touched)
    return findings


def blocked_message(course: str, findings: list[dict[str, Any]]) -> str:
    return (
        f"Not published: {course} may be going out from a copy older than the published "
        "one. " + " ".join(f["message"] for f in findings)
        + " Publish again with the override to go ahead anyway."
    )
