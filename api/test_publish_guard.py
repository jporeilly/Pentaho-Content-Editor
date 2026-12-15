"""The stale-copy publish guard (publish_guard.py), replaying 2026-12-11.

Two local bare repos stand in for Pentaho-Content-Manager (authoring) and
Pentaho-Courses (distribution). The course is shaped like
developer-ai-specialty: course.json with a version, exam.json, a lab
manifest carrying the lab time, a diagram under _assets.

What happened, in the order these tests replay it:

  1. main publishes 0.1.13, then 0.1.14 (new exam, a new diagram).
  2. The owner's shorter lab times sit on a PR branch cut before 0.1.14.
  3. 12-11: the header's Publish runs from that branch - 0.1.14 -> 0.1.13,
     exam and diagram rolled back (Pentaho-Courses bd7b34e).
  4. Next publish from main overwrites the owner's times (d568acf).

The guard must refuse 3 and 4 with the reasons named, let the override
through, and say nothing on 1.
"""

import json
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app as appmod
import core
import publish_guard
from routers import publish as publishmod

COURSE = "developer-ai-specialty"


def _git(args, cwd):
    return subprocess.run(["git", *args], cwd=str(cwd), check=True,
                          capture_output=True, text=True).stdout.strip()


def _commit(root, message):
    _git(["add", "-A", "--", "courses"], root)
    _git(["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", message], root)


def _write(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def _set_version(course: Path, version: str):
    _write(course / "course.json", json.dumps({"id": COURSE, "title": "AI", "version": version}))


def _set_minutes(course: Path, minutes: int):
    _write(course / "08-agents" / "manifest.json",
           json.dumps({"title": "Agents", "order": 8, "minutes": minutes}))


@pytest.fixture
def world(tmp_path, monkeypatch):
    """Authoring checkout on main at 0.1.13, pushed; distribution empty."""
    dist = tmp_path / "courses.git"
    _git(["init", "--bare", "-b", "main", "-q", str(dist)], tmp_path)
    seed = tmp_path / "seed"
    _git(["clone", "-q", str(dist), str(seed)], tmp_path)
    _write(seed / "README.md", "Pentaho-Courses\n")
    _git(["add", "-A"], seed)
    _git(["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "init"], seed)
    _git(["push", "-q", "origin", "main"], seed)

    author_origin = tmp_path / "pcm.git"
    _git(["init", "--bare", "-b", "main", "-q", str(author_origin)], tmp_path)
    root = tmp_path / "pcm"
    course = root / "courses" / COURSE
    _set_version(course, "0.1.13")
    _write(course / "SUMMARY.md", "# Table of contents\n\n* [Agents](08-agents/guide.md)\n")
    _write(course / "08-agents" / "guide.md", "# Agents\n\nBuild an agent.\n")
    _set_minutes(course, 90)
    _write(course / "exam.json", json.dumps({"questions": ["q1"]}))
    _git(["init", "-b", "main", "-q"], root)
    _git(["remote", "add", "origin", str(author_origin)], root)
    _commit(root, "AI 0.1.13")
    _git(["push", "-q", "-u", "origin", "main"], root)

    monkeypatch.setattr(core, "REPO_ROOT", root)
    monkeypatch.setattr(core, "COURSES_DIR", root / "courses")
    monkeypatch.setattr(publishmod, "REPO_URL", str(dist))
    monkeypatch.setattr(publishmod, "CACHE_DIR", tmp_path / "publish-cache")
    return {"root": root, "course": course, "dist": dist, "tmp": tmp_path}


@pytest.fixture
def client():
    return TestClient(appmod.app)


def _published(world, rel):
    check = world["tmp"] / f"check-{len(list(world['tmp'].glob('check-*')))}"
    _git(["clone", "-q", str(world["dist"]), str(check)], world["tmp"])
    p = check / COURSE / rel
    return p.read_text() if p.exists() else None


def _kinds(findings):
    return sorted(f["kind"] for f in findings)


def _replay_up_to_the_branch_publish(world, client):
    """Steps 1-2: main publishes 0.1.13 and 0.1.14; the times wait on a branch."""
    root, course = world["root"], world["course"]
    r = client.post(f"/api/courses/{COURSE}/publish", json={})
    assert r.status_code == 200, r.json()

    _git(["checkout", "-q", "-b", "pr-81-lab-times"], root)
    _set_minutes(course, 30)                       # the owner's shorter time
    _commit(root, "Shorter lab times")
    _git(["push", "-q", "-u", "origin", "pr-81-lab-times"], root)

    _git(["checkout", "-q", "main"], root)
    _set_version(course, "0.1.14")
    _write(course / "exam.json", json.dumps({"questions": ["q1", "q2"]}))
    _write(course / "_assets" / "images" / "diagram.svg", "<svg>agent loop</svg>\n")
    _commit(root, "AI 0.1.14")
    _git(["push", "-q", "origin", "main"], root)
    r = client.post(f"/api/courses/{COURSE}/publish", json={})
    assert r.status_code == 200, r.json()
    assert r.json()["overrode"] == []
    assert '"0.1.14"' in _published(world, "course.json")


# ── the normal publish stays quiet ──────────────────────────────────

def test_a_normal_publish_from_main_is_not_flagged(world, client):
    _replay_up_to_the_branch_publish(world, client)  # asserts both 200s
    # A further edit on main, up to date with origin: still quiet.
    _write(world["course"] / "08-agents" / "guide.md", "# Agents\n\nBuild a better agent.\n")
    diff = client.get(f"/api/courses/{COURSE}/publish/diff").json()
    assert diff["upToDate"] is False and diff["stale"] == []
    r = client.post(f"/api/courses/{COURSE}/publish", json={"commit": True})
    assert r.status_code == 200 and r.json()["overrode"] == []


# ── 2026-12-11: publishing from the PR branch ───────────────────────

def test_the_12_11_branch_publish_is_refused_with_every_reason(world, client):
    _replay_up_to_the_branch_publish(world, client)
    _git(["checkout", "-q", "pr-81-lab-times"], world["root"])

    diff = client.get(f"/api/courses/{COURSE}/publish/diff").json()
    assert _kinds(diff["stale"]) == ["behind", "branch", "lineage", "version"]
    by_kind = {f["kind"]: f for f in diff["stale"]}
    assert "version 0.1.13" in by_kind["version"]["message"]
    assert "0.1.14 is already published" in by_kind["version"]["message"]
    assert "'pr-81-lab-times'" in by_kind["branch"]["message"]
    assert "AI 0.1.14" in by_kind["behind"]["message"]
    # The rolled-back exam and the dropped diagram, by name.
    assert by_kind["lineage"]["files"] == ["_assets/images/diagram.svg", "course.json", "exam.json"]

    # Blocked: nothing committed in either repo, nothing published.
    head = _git(["rev-parse", "HEAD"], world["root"])
    r = client.post(f"/api/courses/{COURSE}/publish", json={"commit": True})
    assert r.status_code == 409
    detail = r.json()["detail"]
    assert _kinds(detail["stale"]) == ["behind", "branch", "lineage", "version"]
    assert detail["message"].startswith(f"Not published: {COURSE}")
    assert _git(["rev-parse", "HEAD"], world["root"]) == head
    assert '"0.1.14"' in _published(world, "course.json")
    assert _published(world, "_assets/images/diagram.svg") is not None


def test_the_override_publishes_and_says_what_it_overrode(world, client):
    _replay_up_to_the_branch_publish(world, client)
    _git(["checkout", "-q", "pr-81-lab-times"], world["root"])
    r = client.post(f"/api/courses/{COURSE}/publish", json={"force": True})
    assert r.status_code == 200
    assert sorted(r.json()["overrode"]) == ["behind", "branch", "lineage", "version"]
    assert '"0.1.13"' in _published(world, "course.json")   # what 12-11 did


# ── d568acf: the publish from main that undid the owner's times ─────

def test_the_follow_up_publish_from_main_is_refused_too(world, client):
    # Main is up to date with a NEWER version, so only lineage can see it:
    # the published lab time came from the branch and main never had it.
    _replay_up_to_the_branch_publish(world, client)
    _git(["checkout", "-q", "pr-81-lab-times"], world["root"])
    assert client.post(f"/api/courses/{COURSE}/publish", json={"force": True}).status_code == 200
    _git(["checkout", "-q", "main"], world["root"])

    r = client.post(f"/api/courses/{COURSE}/publish", json={})
    assert r.status_code == 409
    stale = r.json()["detail"]["stale"]
    assert _kinds(stale) == ["lineage"]
    assert stale[0]["files"] == ["08-agents/manifest.json"]
    assert '"minutes": 30' in _published(world, "08-agents/manifest.json")

    # The fix that was actually made: bring the times to main, then publish.
    _git(["merge", "-q", "--no-edit", "pr-81-lab-times"], world["root"])
    _git(["push", "-q", "origin", "main"], world["root"])
    r = client.post(f"/api/courses/{COURSE}/publish", json={})
    assert r.status_code == 200, r.json()
    assert r.json()["overrode"] == []


# ── behind on main alone ────────────────────────────────────────────

def test_main_behind_origin_for_this_course_is_flagged(world, client, tmp_path):
    root = world["root"]
    other = tmp_path / "other"
    _git(["clone", "-q", str(tmp_path / "pcm.git"), str(other)], tmp_path)
    _set_minutes(other / "courses" / COURSE, 45)
    _commit(other, "Someone else's fix")
    _git(["push", "-q", "origin", "main"], other)

    _write(world["course"] / "08-agents" / "guide.md", "# Agents\n\nLocal edit.\n")
    diff = client.get(f"/api/courses/{COURSE}/publish/diff").json()
    assert _kinds(diff["stale"]) == ["behind"]
    assert "Someone else's fix" in diff["stale"][0]["message"]
    _git(["pull", "-q", "--rebase", "--autostash"], root)
    assert client.get(f"/api/courses/{COURSE}/publish/diff").json()["stale"] == []


def test_a_failed_fetch_blocks_rather_than_passes(world, client):
    _git(["remote", "set-url", "origin", str(world["tmp"] / "gone.git")], world["root"])
    _write(world["course"] / "08-agents" / "guide.md", "# Agents\n\nLocal edit.\n")
    diff = client.get(f"/api/courses/{COURSE}/publish/diff").json()
    assert _kinds(diff["stale"]) == ["unchecked"]


def test_a_course_already_up_to_date_is_not_checked(world, client):
    # Nothing would change upstream, so nothing can be overwritten - even
    # from a branch. Publish stays a no-op rather than a 409.
    assert client.post(f"/api/courses/{COURSE}/publish", json={}).status_code == 200
    _git(["checkout", "-q", "-b", "elsewhere"], world["root"])
    diff = client.get(f"/api/courses/{COURSE}/publish/diff").json()
    assert diff["upToDate"] is True and diff["stale"] == []
    assert client.post(f"/api/courses/{COURSE}/publish", json={}).status_code == 200


# ── version ordering ────────────────────────────────────────────────

@pytest.mark.parametrize("mine,out,older", [
    ("0.1.13", "0.1.14", True),
    ("0.1.9", "0.1.10", True),      # numeric, not string, order
    ("0.1.10", "0.1.9", False),
    ("0.1.14", "0.1.14", False),
    ("0.2", "0.1.16", False),
    ("0.1", "0.1.0", False),
    ("1.0.0", "", False),           # unknown on one side: no claim
])
def test_version_order(mine, out, older):
    assert publish_guard.is_older(mine, out) is older
