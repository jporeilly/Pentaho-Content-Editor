"""The backend as an edition (edition.py).

The rest of the suite runs as the default edition. These tests switch
the edition for one test at a time and check what must differ: the
names, the folder its own files go in, the manager and exam bank it
looks for, which courses it lists, where Publish sends them, and the
words its prompts use.

Each guard here is shown to fail as well as pass: a course of another
edition IS hidden, a repository of another edition IS refused.
"""

import json
import subprocess
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import app as appmod
import core
import edition
import mcp
import paths
import peb
import providers
import tools
from routers import publish as publishmod


@pytest.fixture
def as_edition(monkeypatch):
    """Switch the edition for one test; put it back afterwards."""
    def switch(name: str) -> edition.Edition:
        monkeypatch.setenv(edition.ENV_VAR, name)
        edition.reset()
        return edition.current()
    yield switch
    monkeypatch.delenv(edition.ENV_VAR, raising=False)
    edition.reset()


@pytest.fixture
def courses(tmp_path, monkeypatch):
    """Two courses in one folder: one of each edition."""
    root = tmp_path / "courses"
    for slug, meta in (
        ("developer-di-practitioner", {"id": "developer-di-practitioner", "title": "Default course"}),
        ("pipeline-designer-practitioner",
         {"id": "pipeline-designer-practitioner", "title": "Kilnmark course", "edition": "kilnmark"}),
    ):
        (root / slug).mkdir(parents=True)
        (root / slug / "course.json").write_text(json.dumps(meta))
        (root / slug / "SUMMARY.md").write_text("# Table of contents\n")
    monkeypatch.setattr(core, "COURSES_DIR", root)
    monkeypatch.setattr(providers, "SETTINGS_PATH", tmp_path / "settings.json")
    return root


@pytest.fixture
def client():
    return TestClient(appmod.app)


# ── Choosing the edition ────────────────────────────────────────────

def test_default_when_nothing_names_one(monkeypatch):
    monkeypatch.delenv(edition.ENV_VAR, raising=False)
    monkeypatch.setattr(edition, "MARKER_FILE", Path("no-such-file"))
    edition.reset()
    try:
        assert edition.current().id == "pentaho"
    finally:
        edition.reset()


def test_environment_names_the_edition(as_edition):
    assert as_edition("kilnmark").app_name == "Kilnmark Content Editor"


def test_marker_file_names_the_edition_for_an_install(tmp_path, monkeypatch):
    marker = tmp_path / "edition.txt"
    marker.write_text("kilnmark\n")
    monkeypatch.delenv(edition.ENV_VAR, raising=False)
    monkeypatch.setattr(edition, "MARKER_FILE", marker)
    edition.reset()
    try:
        assert edition.current().id == "kilnmark"
    finally:
        edition.reset()


def test_unknown_edition_is_an_error_not_a_fallback(as_edition):
    with pytest.raises(ValueError, match="Unknown edition"):
        as_edition("Kilnmark")  # exact, lower case
    with pytest.raises(ValueError, match="Unknown edition"):
        edition.resolve("other")


def test_every_edition_has_its_own_identity():
    for name in ("app_name", "state_dir_name", "state_dir_xdg", "editor_key",
                 "manager_key", "exam_bank_key"):
        values = [getattr(e, name) for e in edition.EDITIONS.values()]
        assert len(set(values)) == len(values), name


def test_no_edition_uses_a_word_it_forbids():
    for e in edition.EDITIONS.values():
        text = " ".join(
            v if isinstance(v, str) else " ".join(v)
            for k, v in vars(e).items()
            # The list itself, and the manager's folder name, which is
            # the one code base's and never shown to a learner.
            if k not in ("forbidden_words", "manager_checkout") and v is not None
        ).lower()
        for word in e.forbidden_words:
            assert word.lower() not in text.split() and f" {word.lower()} " not in f" {text} ", (e.id, word)


# ── Its own files, its own manager, its own exam bank ───────────────

def test_installed_state_folder_is_the_editions(as_edition, monkeypatch):
    monkeypatch.setenv("APPDATA", r"C:\Users\someone\AppData\Roaming")
    assert as_edition("kilnmark") and paths._per_user().name == "Kilnmark Content Editor"
    assert as_edition("pentaho") and paths._per_user().name == "Pentaho Content Editor"


def test_checkout_state_is_not_shared_between_editions(as_edition):
    as_edition("pentaho")
    default = paths._checkout()
    as_edition("kilnmark")
    assert default == paths.API_DIR
    assert paths._checkout() == paths.API_DIR / ".state-kilnmark"


def test_manager_is_looked_up_under_the_editions_key(as_edition):
    as_edition("kilnmark")
    assert tools._pcm_key() == r"SOFTWARE\Kilnmark Academy\Kilnmark Content Manager"
    as_edition("pentaho")
    assert tools._pcm_key() == r"SOFTWARE\Pentaho Presales Engineering\Pentaho Content Manager"


def test_kilnmark_never_opens_the_default_exam_bank(as_edition):
    as_edition("kilnmark")
    assert peb._checkout_names() == ()
    assert peb._install_shapes() == ("kilnmark-exam-bank.exe",)
    assert "Kilnmark" in peb._peb_key()
    as_edition("pentaho")
    assert "Pentaho-Exam-Bank" in peb._checkout_names()


# ── Which courses it shows ──────────────────────────────────────────

def test_each_edition_lists_only_its_own_courses(as_edition, courses, client):
    as_edition("pentaho")
    assert [c["id"] for c in client.get("/api/courses").json()] == ["developer-di-practitioner"]
    as_edition("kilnmark")
    assert [c["id"] for c in client.get("/api/courses").json()] == ["pipeline-designer-practitioner"]


def test_a_course_of_another_edition_cannot_be_opened(as_edition, courses, client):
    as_edition("kilnmark")
    assert client.get("/api/courses/pipeline-designer-practitioner").status_code == 200
    r = client.get("/api/courses/developer-di-practitioner")
    assert r.status_code == 404 and "another edition" in r.json()["detail"]
    as_edition("pentaho")
    assert client.get("/api/courses/developer-di-practitioner").status_code == 200
    assert client.get("/api/courses/pipeline-designer-practitioner").status_code == 404


def test_health_says_which_edition_the_backend_is(as_edition, courses, client):
    as_edition("kilnmark")
    assert client.get("/api/health").json()["edition"] == "kilnmark"


# ── Where the courses are ───────────────────────────────────────────

def test_courses_folder_can_sit_outside_the_manager(tmp_path, monkeypatch):
    elsewhere = tmp_path / "kilnmark-courses"
    monkeypatch.setenv("PCM_COURSES_DIR", str(elsewhere))
    monkeypatch.setattr(providers, "SETTINGS_PATH", tmp_path / "settings.json")
    assert core._courses_dir(tmp_path / "manager") == elsewhere.resolve()
    monkeypatch.delenv("PCM_COURSES_DIR")
    assert core._courses_dir(tmp_path / "manager") == tmp_path / "manager" / "courses"


def test_another_editions_courses_never_default_into_the_manager(as_edition, tmp_path, monkeypatch):
    # The manager's own courses folder holds the default edition's
    # courses. With nothing set, another edition keeps its courses in its
    # own state folder, never in there.
    monkeypatch.delenv("PCM_COURSES_DIR", raising=False)
    monkeypatch.setattr(providers, "SETTINGS_PATH", tmp_path / "settings.json")
    monkeypatch.setenv("EDITOR_STATE_DIR", str(tmp_path / "state"))
    paths.reset()
    try:
        as_edition("kilnmark")
        manager = tmp_path / "manager"
        found = core._courses_dir(manager)
        assert found == (tmp_path / "state" / "courses").resolve()
        assert manager not in found.parents
        as_edition("pentaho")
        assert core._courses_dir(manager) == manager / "courses"
    finally:
        monkeypatch.delenv("EDITOR_STATE_DIR")
        paths.reset()


def test_scripts_are_told_the_edition_and_the_courses_folder(as_edition, courses):
    as_edition("kilnmark")
    env = core.script_env()
    assert env[edition.ENV_VAR] == "kilnmark"
    assert env["PCM_COURSES_DIR"] == str(courses)


def test_a_manager_without_the_edition_is_refused(tmp_path, monkeypatch, as_edition):
    """A Kilnmark editor pointed at a manager that has no Kilnmark
    edition would scaffold with the other edition's scripts, into that
    repository's own courses. It is refused, and never offered."""
    plain = tmp_path / "found" / "content-manager"
    (plain / "courses").mkdir(parents=True)
    (plain / "scripts").mkdir()
    (plain / "scripts" / "new-course.mjs").write_text("", encoding="utf-8")
    with_edition = tmp_path / "found" / "content-manager-kilnmark"
    (with_edition / "courses").mkdir(parents=True)
    (with_edition / "scripts" / "editions").mkdir(parents=True)
    (with_edition / "scripts" / "editions" / "kilnmark.json").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(core, "_candidate_roots", lambda: [tmp_path / "found"])

    as_edition("kilnmark")
    problem = core.repo_problem(plain)
    assert problem and "no kilnmark edition" in problem
    assert not any(w.lower() in problem.replace(str(plain), "").lower() for w in ("pentaho", "kettle"))
    assert core.repo_problem(with_edition) is None
    assert [Path(c["path"]).name for c in core.find_repo_candidates()] == ["content-manager-kilnmark"]
    with pytest.raises(HTTPException) as refused:
        core.set_repo_root(plain, persist=False)
    assert refused.value.status_code == 400

    # The default edition asks for nothing new: both are its to use.
    as_edition("pentaho")
    assert core.repo_problem(plain) is None
    assert len(core.find_repo_candidates()) == 2


def test_an_unset_manager_folder_is_reported_without_a_made_up_path(tmp_path, monkeypatch, as_edition):
    unset = (tmp_path / "install" / "Some-Repository-Name").resolve()
    monkeypatch.setattr(core, "DEFAULT_REPO", unset)
    as_edition("kilnmark")
    assert core.repo_problem(unset) == "No Content Manager folder has been chosen yet."
    # A folder someone did name is still quoted back to them.
    assert core.repo_problem(tmp_path / "typed-by-hand") == f"No folder at {tmp_path / 'typed-by-hand'}."
    as_edition("pentaho")
    assert core.repo_problem(unset) == f"No folder at {unset}."


def test_git_follows_the_courses_when_they_are_outside_the_manager(tmp_path, monkeypatch, as_edition):
    as_edition("pentaho")
    monkeypatch.delenv("PCM_COURSES_DIR", raising=False)
    monkeypatch.setattr(providers, "load_settings", lambda: {})
    manager = (tmp_path / "manager").resolve()
    monkeypatch.setattr(core, "REPO_ROOT", manager)
    # Nothing moves the courses: git runs in the manager's folder, even
    # when COURSES_DIR still points somewhere else (a test that stands a
    # temporary clone in as REPO_ROOT must never reach the real one).
    monkeypatch.setattr(core, "COURSES_DIR", tmp_path / "real-checkout" / "courses")
    assert core.courses_repo_root() == manager
    # Moved, but still inside the manager: the manager's folder.
    monkeypatch.setenv("PCM_COURSES_DIR", str(manager / "other-courses"))
    assert core.courses_repo_root() == manager
    # Moved outside it: the courses folder's parent.
    monkeypatch.setenv("PCM_COURSES_DIR", str(tmp_path / "kilnmark-courses" / "courses"))
    assert core.courses_repo_root() == (tmp_path / "kilnmark-courses").resolve()


# ── Publish ─────────────────────────────────────────────────────────

def test_an_edition_with_no_repository_refuses_to_publish(as_edition, courses, client, monkeypatch):
    as_edition("kilnmark")
    monkeypatch.setattr(publishmod, "REPO_URL", edition.current().publish_url)
    assert edition.current().publish_url is None
    config = client.get("/api/publish/config").json()
    assert config["enabled"] is False and config["edition"] == "kilnmark"
    r = client.post("/api/courses/pipeline-designer-practitioner/publish", json={})
    assert r.status_code == 409
    assert "no course repository yet" in r.json()["detail"]
    assert "Nothing was sent" in r.json()["detail"]


def _bare_repo(tmp_path: Path, marker: str | None) -> Path:
    """A course repository on disk, with or without an edition marker."""
    work = tmp_path / "work"
    work.mkdir()
    git = tools.git() or "git"
    run = lambda *a: subprocess.run([git, *a], cwd=str(work), check=True, capture_output=True)
    run("init", "-q", "-b", "main")
    (work / "README.md").write_text("courses\n")
    if marker is not None:
        (work / publishmod.REPO_MARKER).write_text(marker + "\n")
    run("add", "-A")
    run("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "start")
    bare = tmp_path / "remote.git"
    subprocess.run([git, "clone", "-q", "--bare", str(work), str(bare)], check=True, capture_output=True)
    return bare


@pytest.mark.parametrize("ours,marker,allowed", [
    ("pentaho", None, True),         # the repository that existed before editions
    ("pentaho", "kilnmark", False),  # the default editor, a Kilnmark repository
    ("kilnmark", None, False),       # the Kilnmark editor, the default repository
    ("kilnmark", "kilnmark", True),
])
def test_publish_checks_the_repository_is_this_editions(
        as_edition, tmp_path, monkeypatch, ours, marker, allowed):
    as_edition(ours)
    monkeypatch.setattr(publishmod, "REPO_URL", str(_bare_repo(tmp_path, marker)))
    monkeypatch.setattr(publishmod, "CACHE_DIR", tmp_path / "cache")
    if allowed:
        assert (publishmod._fresh_clone() / "README.md").is_file()
    else:
        with pytest.raises(HTTPException) as refused:
            publishmod._fresh_clone()
        assert refused.value.status_code == 409
        assert "Nothing was sent" in refused.value.detail


# ── Prompts ─────────────────────────────────────────────────────────

def test_kilnmark_lab_prompt_uses_none_of_its_forbidden_words_as_instructions(as_edition):
    this = as_edition("kilnmark")
    for kind in ("workshop", "page"):
        prompt = core._lab_prompt("Read a file", "- read\n- filter", kind)
        # The one place the words may stand is the line that forbids them.
        rule = edition.forbidden_rule()
        assert rule in prompt
        rest = prompt.replace(rule, "").lower()
        for word in this.forbidden_words:
            assert f" {word.lower()} " not in f" {rest} ".replace("`", " ").replace(".", " "), word
        assert "British English" in prompt
        assert "nodes joined by edges" in prompt
        assert "check label" in prompt or kind == "page"


def test_review_rewrite_and_chat_prompts_follow_the_edition(as_edition, courses, client, monkeypatch):
    seen: list[str] = []
    monkeypatch.setattr(providers, "generate",
                        lambda prompt, system, timeout=240: seen.append(system + "\n" + prompt) or "[]")
    monkeypatch.setattr(providers, "chat",
                        lambda messages, system, timeout=240: seen.append(system) or "ok")

    def run() -> str:
        seen.clear()
        assert client.post("/api/rewrite", json={"text": "Some text."}).status_code == 200
        assert client.post("/api/review", json={"body": "# A lab\n\nText."}).status_code == 200
        assert client.post("/api/chat", json={"messages": [{"role": "user", "content": "hi"}]}).status_code == 200
        assert len(seen) == 3
        return "\n".join(seen)

    as_edition("kilnmark")
    text = run()
    note = edition.forbidden_note()
    assert text.count(note) == 3
    rest = text.replace(note, "")
    assert "Pentaho" not in rest and "PDI" not in rest
    assert "British English" in rest and "Kilnmark" in rest

    as_edition("pentaho")
    text = run()
    assert "American English" in text and "as PDI shows them" in text
    assert edition.forbidden_note() == ""


def test_default_lab_prompt_is_unchanged_by_editions(as_edition):
    as_edition("pentaho")
    prompt = core._lab_prompt("Read a file", None, "workshop")
    assert "Start Spoon" in prompt and "American English" in prompt
    assert edition.forbidden_rule() == ""


def test_grounding_block_is_named_for_the_edition(as_edition):
    hits = [{"title": "A page", "url": "", "snippet": "text"}]
    as_edition("kilnmark")
    assert mcp.as_context(hits).startswith("Relevant Kilnmark documentation")
    as_edition("pentaho")
    assert mcp.as_context(hits).startswith("Relevant Pentaho documentation")
