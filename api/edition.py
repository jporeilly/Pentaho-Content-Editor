"""Which edition this editor is, and everything that follows from it.

The Content Manager's Engine builds as editions (its docs/EDITIONS.md):
one code base, one build for each product's courses. The editor's pages
follow the same switch (src/editions.ts). This module is the backend's
half: the names it registers under, the folder it keeps its own files
in, the manager and exam bank it looks for, where Publish sends a
course, and the words its writing prompts use.

How the edition is chosen, first answer wins:

1. ``VITE_PCM_EDITION`` in the environment. The same variable the pages
   and the Engine are built with, so one setting decides all three.
   ``scripts/with-edition.mjs`` and ``start-editor.ps1 -Edition`` set it.
2. ``api/edition.txt``, one word. The installer build writes it into the
   staged copy (``desktop/scripts/stage-app.ps1``), because an installed
   editor has no shell to set a variable in.
3. The default edition.

A name that is no edition is an error, never a quiet fall back: an
editor that guessed the wrong edition would list, and could publish,
another product's courses.

**Never write a product's name into a route or a prompt.** Add a field
here and read it from ``edition.current()``.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

API_DIR = Path(__file__).resolve().parent
MARKER_FILE = API_DIR / "edition.txt"
ENV_VAR = "VITE_PCM_EDITION"
DEFAULT_ID = "pentaho"

# The key in course.json that says which edition a course belongs to.
# The default edition's courses carry no key; every other edition's
# carry its id. The manager's scaffolder writes it and its checker
# reads it (scripts/lib/course-authoring.mjs).
COURSE_KEY = "edition"


@dataclass(frozen=True)
class Edition:
    id: str
    # ── Identity ──
    app_name: str                 # the API's title, the publish commit's author
    manager_name: str             # the learner's app, in messages
    state_dir_name: str           # under %APPDATA%, the installed case
    state_dir_xdg: str            # under ~/.local/share
    editor_key: str               # registry: the installer's courses hint
    manager_key: str              # registry: the manager's install folder
    manager_checkout: str         # the sibling folder a checkout looks for
    # ── The exam bank ──
    exam_bank_key: str
    exam_bank_exes: tuple[str, ...]
    exam_bank_checkouts: tuple[str, ...]
    # ── Publish ──
    # None: this edition has no course repository yet, and Publish says
    # so. Never a fall back to another edition's repository.
    publish_url: str | None
    publish_ref: str
    publish_name: str             # the repository, in a sentence
    commit_email: str
    # ── Docs grounding ──
    docs_url: str                 # the default in Settings; "" for none
    docs_title: str               # a hit with no title of its own
    docs_heading: str             # the heading over the grounding block
    # ── Writing prompts ──
    subject: str                  # "hands-on <subject> workshops"
    product: str                  # "exactly as <product> shows them"
    chat_scope: str               # what the chat answers questions about
    english: str                  # the language rule's first bullet
    english_name: str             # the same, as two words in a sentence
    # Words a course of this edition never uses. The manager's edition
    # holds the same list (src/edition/editions.ts `forbiddenWords`);
    # src/edition.test.ts fails when the two differ.
    forbidden_words: tuple[str, ...] = field(default_factory=tuple)


PENTAHO = Edition(
    id="pentaho",
    app_name="Pentaho Content Editor",
    manager_name="Pentaho Content Manager",
    state_dir_name="Pentaho Content Editor",
    state_dir_xdg="pentaho-content-editor",
    editor_key=r"SOFTWARE\Pentaho\ContentEditor",
    manager_key=r"SOFTWARE\Pentaho Presales Engineering\Pentaho Content Manager",
    manager_checkout="Pentaho-Content-Manager",
    exam_bank_key=r"SOFTWARE\Pentaho\ExamBank",
    exam_bank_exes=("pentaho-exam-bank.exe", "exam-bank.exe"),
    exam_bank_checkouts=("Pentaho-Exam-Bank", "Pentaho-Question-Bank", "question_bank"),
    publish_url="https://github.com/jporeilly/Pentaho-Courses.git",
    publish_ref="main",
    publish_name="Pentaho-Courses",
    commit_email="jporeilly@users.noreply.github.com",
    docs_url="https://docs.pentaho.com/~gitbook/mcp",
    docs_title="Pentaho docs",
    docs_heading="Relevant Pentaho documentation (ground your answer in this):",
    subject="Pentaho",
    product="PDI",
    chat_scope="Pentaho / PDI",
    english=(
        "- American English (behavior, color, organize, catalog). A check box is\n"
        "  selected or cleared, never ticked."
    ),
    english_name="American English",
)

KILNMARK = Edition(
    id="kilnmark",
    app_name="Kilnmark Content Editor",
    manager_name="Kilnmark Content Manager",
    state_dir_name="Kilnmark Content Editor",
    state_dir_xdg="kilnmark-content-editor",
    editor_key=r"SOFTWARE\Kilnmark\ContentEditor",
    manager_key=r"SOFTWARE\Kilnmark Academy\Kilnmark Content Manager",
    # The manager is one code base for every edition, so a checkout has
    # the same folder name whichever edition is built from it.
    manager_checkout="Pentaho-Content-Manager",
    exam_bank_key=r"SOFTWARE\Kilnmark\ExamBank",
    exam_bank_exes=("kilnmark-exam-bank.exe",),
    # No checkout names: a checkout of the exam bank is the default
    # edition's bank until that tool has editions of its own. Opening it
    # from here would put Kilnmark questions in the other bank.
    exam_bank_checkouts=(),
    publish_url=None,
    publish_ref="main",
    publish_name="the Kilnmark course repository",
    commit_email="jporeilly@users.noreply.github.com",
    docs_url="",
    docs_title="Kilnmark docs",
    docs_heading="Relevant Kilnmark documentation (ground your answer in this):",
    subject="Kilnmark",
    product="Kilnmark",
    chat_scope="Kilnmark",
    english=(
        "- British English (behaviour, colour, organise, catalogue). A check box\n"
        "  is selected or cleared, never ticked."
    ),
    english_name="British English",
    forbidden_words=(
        "Pentaho", "Kettle", "PDI", "Spoon", "Hop", "hops",
        "transformation", "transformations", "job entry", "job entries",
        "Hitachi", "Carte", "kjb", "ktr",
    ),
)

EDITIONS: dict[str, Edition] = {e.id: e for e in (PENTAHO, KILNMARK)}

_current: Edition | None = None


def resolve(name: str | None) -> Edition:
    """The edition a name stands for. Empty means the default."""
    if not name:
        return EDITIONS[DEFAULT_ID]
    try:
        return EDITIONS[name]
    except KeyError:
        raise ValueError(
            f'Unknown edition "{name}". Known editions: {", ".join(EDITIONS)}.'
        ) from None


def _named() -> str | None:
    from_env = os.environ.get(ENV_VAR)
    if from_env:
        return from_env.strip()
    try:
        word = MARKER_FILE.read_text(encoding="utf-8").strip()
    except OSError:
        return None
    return word or None


def current() -> Edition:
    """This process's edition. Cached; `reset()` after changing the
    environment in a test."""
    global _current
    if _current is None:
        _current = resolve(_named())
    return _current


def reset() -> None:
    global _current
    _current = None


# ── Which edition a course belongs to ───────────────────────────────


def of_course(meta: dict[str, Any] | None) -> str:
    """The edition a course.json names; the default when it names none."""
    value = (meta or {}).get(COURSE_KEY)
    return value if isinstance(value, str) and value else DEFAULT_ID


def owns(meta: dict[str, Any] | None) -> bool:
    """Is this course one of this edition's?

    The editor lists, opens and publishes only its own edition's
    courses. Without this, an editor pointed at the wrong folder would
    show another product's courses as if they were its own, and Publish
    would send them wherever this edition publishes.
    """
    return of_course(meta) == current().id


# ── Words a course must not use ─────────────────────────────────────


def forbidden_note() -> str:
    """The same rule as one sentence, for a prompt written as prose."""
    words = current().forbidden_words
    if not words:
        return ""
    listed = ", ".join(f'"{w}"' for w in words)
    return (
        f" Never name another data product or use its terms; these words must "
        f"not appear: {listed}."
    )


def forbidden_rule() -> str:
    """A prompt line that keeps the edition's forbidden words out of a
    draft, or "" when the edition forbids none."""
    words = current().forbidden_words
    if not words:
        return ""
    listed = ", ".join(f'"{w}"' for w in words)
    return (
        f"- Never name another data product or use its terms. These words must "
        f"not appear anywhere: {listed}. {current().product} has nodes, edges, "
        f"pipelines and flows: use those words."
    )
