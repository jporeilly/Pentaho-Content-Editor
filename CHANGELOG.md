# Changelog — Pentaho Content Editor

The authoring surface for `courses/`. Versioned separately from the
Pentaho Content Manager learner app, which it is not shipped with: the
editor runs from source on an author's machine and never reaches a VM.

Entries before 1.0.0 live in the learner app's
[CHANGELOG](../CHANGELOG.md), where the editor had no version of its own
and rode along with the app's. That is the thing 1.0.0 fixes.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project aims to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Editions.** One code base now builds an editor for each product's
  courses, on the Content Manager's switch (`VITE_PCM_EDITION`): the
  default Pentaho Content Editor, unchanged, and a Kilnmark Content
  Editor. The pages take every product word from `src/editions.ts`, the
  backend from `api/edition.py`; the two are checked against each other
  at start-up, and the pages load no course from a backend of another
  edition. `scripts/with-edition.mjs` and `start-editor.ps1 -Edition`
  run it as one. Full page: `docs/EDITIONS.md`.
- **A course belongs to an edition** (`course.json` `edition`; none means
  the default). An editor lists, opens and publishes only its own
  edition's courses.
- **Courses can live outside the manager's folder** (`PCM_COURSES_DIR`,
  `start-editor.ps1 -CoursesDir`, the `coursesDir` setting). Another
  edition's courses are never scaffolded into the manager's `courses/`.
- **An edition's editor refuses a manager without that edition**
  (`scripts/editions/<edition>.json` missing): its scripts would scaffold
  from the default templates into that repository's own courses. The
  first-run screen no longer offers such a folder, and an unset folder
  reads "not chosen yet" instead of a made-up path.
- **Publish checks the repository's edition** (a `.edition` file at its
  root; none means the default) before anything is copied. The Kilnmark
  edition has no course repository yet, so its Publish refuses and says
  nothing was sent.
- **The Kilnmark edition's installer overlay**
  (`desktop/src-tauri/tauri.kilnmark.conf.json`, `npm run dist:kilnmark`):
  its own name, program file, identifier, icon (pencil badge), wizard
  graphics, licence text and wizard wording. Not built or released.

### Changed

- The manager's install folder is looked up in both registry hives, so
  an editor finds a manager installed for one account as well as one
  installed for all.
- The Exam Bank's install folder is looked up in both registry hives
  too, the person's own first, and the Questions button now tells the
  bank which courses folder the editor is working in
  (`PCM_COURSES_DIR`).
- The desktop shell's start-up page and startup report take the app's
  name from the shell, not from a literal.

## [1.34.0] - 2026-12-16

### Added

- **Publish refuses a copy older than the published course.** On
  2026-12-11 the header's Publish ran from a Content Manager checkout
  sitting on a PR branch and took developer-ai-specialty from 0.1.14 back
  to 0.1.13 in Pentaho-Courses, rolling back exam.json and the pictures
  and dropping a diagram; the next publish, from main, then overwrote the
  owner's lab times the branch had carried. Neither said a word. Before
  it changes anything, Publish now checks (`api/publish_guard.py`):
  - **version**: course.json's version is lower than the published one;
  - **branch**: the checkout is not on `main`;
  - **behind**: `origin/main` has commits to this course the checkout lacks;
  - **lineage**: a published file the publish would overwrite or delete
    holds content this checkout's git history has never had, so it came
    from elsewhere. This compares git blob ids, so it needs no record of
    which commit each publish came from, and it is the check that catches
    the second overwrite too (from main, up to date, newer version).

  Any finding refuses the publish with 409 before the authoring commit,
  naming every reason; a check that cannot run (a failed fetch) refuses
  rather than passes. The header's button then reads **⚠ Publish anyway**
  and only that click sends the override (`force`), the same shape as
  Save's conflict. *Check changes* in Course settings lists the findings
  up front. A course with nothing to change is never refused. Pinned by
  `api/test_publish_guard.py`, which replays 12-11 and the follow-up.


## [1.33.0] - 2026-12-08

### Added

- **Web link buttons.** Pentaho → *Web link button* inserts a button that
  opens a web page in the learner's browser, e.g. *Open EMQX Dashboard* at
  `http://localhost:18083`. Pick one of the course's links or make a new
  one (name, address, optional verb such as *Log into*). A new link is saved
  into course.json `launchers` first, so the guide's
  `<button data-launch="emqx-dashboard">` never names a key the course
  lacks. Course settings gains a *Web link buttons* section to edit, add
  and remove them; program launchers such as Spoon are left as they are.
  The Content Manager already opened URL launchers, so it needs no change.

### Fixed

- `trackPicker.test.tsx` still expected "Certification" at level 3. The
  Content Manager has awarded a course accreditation at every level since
  `0d939fce`; the test and the dialog's hint now say so.


## [1.32.1] - 2026-11-25

### Fixed

- **The desktop app carries the release version.** 1.32.0 was tagged without
  its desktop version files; nothing was built from it.


## [1.32.0] - 2026-11-25

### Fixed

- **The preview shows table columns as the Content Manager 0.7.50 does.**
  Short names in a table stay on one line and the prose wraps, so
  `day_of_month` no longer breaks in the middle.


## [1.31.0] - 2026-11-17

### Added

- **⇣ Pull, beside the Courses pill.** Shown only while the Content
  Manager checkout is behind its remote (or has diverged). It fetches,
  then rebases the checkout onto the remote (`POST /api/repo/pull`) and
  re-reads the course list, the structure, the course's version and the
  open lab from disk. Your edits come first: unsaved text in the editor
  is refused ("Save this lab first"), saved but uncommitted files are
  carried across (`--autostash`) unless the remote changed the same file,
  in which case nothing is pulled and the files are named, and a rebase
  that stops on a conflict is aborted, which leaves the checkout as it
  was. Undo history is cleared after a pull, so Ctrl+Z cannot bring back
  the pre-pull text for a Save to write over the change.

- **Media > Interactive walkthrough placeholder** writes
  `<figure class="pcm-walkthrough">` with only its caption
  (`Interactive walkthrough: coming soon`), the figure Media Studio's
  Export to course fills with the embedded player and the Content Manager
  (from its next release) draws as the video placeholder's caption row.
  Below **Walkthrough placeholder** in the menu, as the figure sits below
  the video in a lab (COURSE-STANDARD 3.5).
- **A seeded installer, for a machine with no Content Manager checkout.**
  `npm run dist:seeded` (in `desktop/`) builds
  `Pentaho Content Editor_<version>_x64-seeded-setup.exe`, which carries
  a pruned copy of a Content Manager tree and opens straight onto its
  courses. The plain installer is unchanged and stays the right one for
  an author who already has a checkout.
  - **What it carries**: the courses (`PCE_SEED_COURSES=a,b` or
    `npm run stage:seed -- --courses a,b` for a subset; every course
    otherwise, which is large), the four authoring scripts and what they
    import, the two TypeScript modules `verify-course.mjs` imports, and
    the `node_modules` closure of `lowlight`. That last part is why a
    seeded editor can Verify without `npm install` anywhere: the learner
    app's installer vendors `node.exe` but not npm.
  - **Only tracked files ship.** Courses are staged from
    `git ls-files`, because the distribution repo is public and an
    installer is a second way for an ignored `.env` to leave the
    building. Outside git a short skip list applies instead.
  - **First run** lays the seed out under the editor's data folder
    (`%APPDATA%\com.pentaho.content-editor\pcm-seed`) and edits that,
    since the install tree is read-only. It ranks below `PCM_REPO`, a
    saved choice and the installer's registry hint, so a real checkout
    always wins and nothing is saved that a later checkout would have to
    undo.
  - **Upgrades never touch an author's courses.** A course is copied only
    if missing, and none is ever deleted. The scripts, `src/` and
    `node_modules/` are replaced when the seed's id changes, and the id
    is a hash of exactly those, so editing a lab changes nothing.
  - `/api/setup` gains `seeded`, true when the open courses are that copy.
  - **Uninstall**: the install-tree seed is removed, and the author's
    copy is not, unless "delete application data" is ticked. It is
    unticked by default, and ticking it now also deletes edited courses.
- `desktop/scripts/stage-seed.mjs`, in Node so it runs under pytest on any
  OS. It refuses to run without `npm install` in the checkout, will not
  delete a directory that is not a seed, and finishes by running the
  staged `verify-course.mjs`.
- `collect-installer.ps1 -Suffix <name>` keeps a seeded and a plain
  installer of one version side by side in `dist\`.


## [1.30.0] - 2026-10-21

### Changed

- **The preview is built against Content Manager 0.7.42 (`f7b23060`)**
  (owner, 2026-10-21: "please complete both"; "coordinate and sync merge
  to ensure we have clean builds"). It now shows what 1.29.0's preview
  did not:
  - **One-step workshops:** a single numbered tab is a one-dot stepper
    (CT 14, RD 10 and 19, Installation 11). It was a switch with one
    option.
  - **Long steppers:** eleven steps fit a narrow preview.
  - **Annotated figures** (Media Studio's Export to course) show their
    pins and caption, with the picture's URL rewritten once. Twice broke
    it under the packaged editor's root-relative `/api/courses/` base.
  - **Built from a clean copy:** the build runs against a worktree at
    the v0.7.42 tag after `npm ci` (vite 8.3.4, dompurify 3.4.16), not
    the shared checkout.
- **trackPicker test** pins the Pentaho Data Integration track by id,
  not by its label, which 0.7.40 changed (`e966889`).


## [1.29.0] - 2026-10-20

### Changed

- **The preview shows every choice as a switch** (owner, 2026-10-20:
  "rebuild PCE"). Built against Content Manager 0.7.39 (`e63bf3b4`),
  where a tab block whose titles are all numbered is a stepper and every
  other block is a switch, on the page as well as in a tab. 1.28.0's
  preview still drew top-level choices as underlined tabs, so it no
  longer matched what learners see. The preview renders through the
  app's `MarkdownBody` and `app.css` (`@app`), so no code here changed
  for it.
- **Insert tabs' "Choices, pick one" note** now says what the guide
  shows: a switch, buttons on one row with More for the rest. It used to
  say tabs on one row, or a small switch inside another tab.


## [1.28.0] - 2026-10-19

### Changed

- **Insert tabs asks: steps or choices** (owner, 2026-10-19, with the
  Content Manager's new tab looks, PCM `1457a27a`). The guide now shows a
  tab block whose titles are all numbered as a **stepper** (numbered
  dots, the step's title, Previous / Next), and any other block as tabs
  on one row with **More**, or a small switch inside another tab. So the
  dialog asks **Steps, done in order** or **Choices, pick one**:
  - **Steps:** the dialog numbers the titles itself (`1. Read`,
    `2. Write`), once, even when the author typed a number
    (`tabsMarkdown`, `bareTitle`).
  - **Choices:** never numbered, and a typed `1.` is dropped, so a choice
    cannot become a stepper by accident.
  - **Defaults:** a Windows 11 course starts on Steps; others keep the
    Windows / macOS-Linux pair as Choices.
  - **The preview** shows the new looks with no change here: it renders
    through the app's `MarkdownBody` and `app.css` (`@app`).
  - **Tests:** `tabsModalKind.test.tsx`, 7 tests; with steps left
    unnumbered 5 fail.
- **Media > Image and upload / paste / drop write the house figure**
  (Content Manager COURSE-STANDARD 6, checker S303): six lines,
  `<div align="center">` / `<figure>` / `<img src alt width>` /
  `<figcaption>Caption</figcaption>` / `</figure>` / `</div>`. All HTML, so
  no blank lines to get wrong: the old form put a markdown `![...]` inside
  the `<figure>`, and one edit that dropped its blank lines lost Hello
  World's "What you build" picture. An uploaded picture gets its own
  on-screen width (`pictureWidth`, `src/houseFigure.ts`: the pixel width,
  divided by the display scale for a 150% / 200% PNG capture, at most 800);
  a pasted path's `#w=NNN` hint becomes the width. Alt text is quoted
  exactly, so a formula's `[FIELD]` references survive (`"` and `<` are
  written as entities).

### Removed

- **Media > Image — centred, float left and float right.** Every course
  picture is a centred house figure since the 2026-10-17 sweep of all 13
  courses; a float is not one.


## [1.27.0] - 2026-10-17

### Added

- **Windows 11 courses (Content Manager COURSE-STANDARD 3.5).** A course
  whose `course.json` sets `"platform": "windows11"` (DI, BA and
  pdi-2hr-lab first; the rest after the owner checks those) is a Windows 11
  workshop. In such a course the AI lab draft asks for the Start PDI
  PowerShell block alone, "or from PowerShell:", and never a tab per
  operating system; the **Tabs** dialog starts from numbered steps, not
  the Windows / macOS-Linux pair. Every other course is unchanged. Course
  Settings already keeps keys it does not edit, so the flag survives a save.
- **Media > Walkthrough placeholder.** A walkthrough still to record: a
  figure holding only the video caption, which the Engine renders as the
  video icon and "Walkthrough: coming soon", never a broken player.
  Recording it later is one line, the video above the caption, as
  **Video - with caption** writes it. It replaces Loom cards and
  `vimeo.com/placeholder`, which the app shows as an image that cannot
  load.

### Changed

- **Every workshop is worded the same way: the course standard's
  phrasebook.** The owner: "each call to action and phrasing should be
  consistent across all the workshops. this should be set as a standard
  in the PCE course template." The Content Manager's
  `docs/COURSE-STANDARD.md` now has the phrasebook (section 2.1): a
  button, tab or option is selected, a check box selected or cleared, a
  key pressed and in backticks, a menu path one bold span, the same
  sentences for starting Spoon, new and save, adding a step, hops,
  preview and run, and `> **Success:** Checkpoint:` after every result.
  Here, three places follow it: **Verify** runs the verifier with
  `--standard`, so the standard's findings (S501-S507 among them) show
  as warnings where the author works, never failing Verify (an older
  verifier drops the flag); the AI draft prompt asks for those sentences;
  and the AI review checks them, and flags a step that only shows a
  screenshot. Three tests, each shown failing on the old code.
- **AI-drafted labs and AI reviews follow the course standard.** The
  Content Manager now has `docs/COURSE-STANDARD.md`, and its checker
  measures every course against it; the owner asked for it to be the
  editor's template too. New labs from the scaffolder already were, but
  the AI draft prompt still asked for a `> **Note:**` opener, made Lab
  Files optional and said steps are "ticked off". It now asks for the
  standard's shapes: for a workshop, the `> **Warning:**` banner with
  What you'll do, Prerequisites and Estimated time, Success checkpoints,
  an Under the hood panel and a Lab Files section; for a topic page, the
  intro block and What You'll Learn; and for both, American English,
  bold UI labels as PDI shows them, no filler or unsourced claims. The
  AI review checks the same points. A test pins the prompt (shown failing
  on the old one).


## [1.26.2] - 2026-10-08

### Security

- **Publish no longer pushes gitignored files to the public repo.** It
  used to copy every file under `courses/<id>/` except a fixed junk list
  and the course-root `README.md`, ignoring `.gitignore`. A `.env` or a
  secrets file in a workshop's `files/` folder would have gone to
  Pentaho-Courses on the next Publish. The first one found was a
  `config/.kettle/kettle.properties` in architect-con-specialty, never
  published so far. Publish now asks git
  (`git ls-files --others --ignored --exclude-standard`) and skips
  every ignored file, so the root `.gitignore`, a workshop's nested
  one and `.git/info/exclude` all count.
  - **Already-published ignored files keep publishing.** The
    `.env.template` in architect-con-specialty and the two sample
    databases in developer-ai-specialty are ignored (`.env.*`, `*.db`)
    but were put in the distribution repo on purpose. Skipping them
    would delete them from every VM. "Published" means tracked in
    Pentaho-Courses: the publish cache is now cleaned with `-x`, so an
    ignored leftover in the cache cannot pass for published. To publish
    a new ignored file on purpose, force-add it in the Content Manager
    (`git add -f`). Tracked files always publish.
  - **The author is told what was left out.** The diff and the publish
    response carry `skippedIgnored`. **⚙ Course → Check changes** lists
    the files under the diff, and both Publish buttons name them in
    their result line.
  - **Fails closed.** If git cannot read the ignore rules (the courses
    are not in a git checkout), Publish refuses with a 502 instead of
    publishing everything.


## [1.26.1] - 2026-10-05

### Changed

- **Secrets stay out of the course files** (Content Manager 0.7.2,
  whose `docs/SECRETS.md` explains the model). Courses are published to
  a public repository, so the exam secret, a Contact Us relay secret, a
  Logic App URL (its `sig=` is the key) and the GA4 api secrets now
  reach machines through the installers and provisioning instead.
  - **Course → Exam & results** no longer has a **Shared secret** box;
    a note under the webhook says where the secret lives.
  - The API refuses a course or exam save that would write a secret
    (`api/published_secrets.py`, the Python twin of the Content
    Manager's `published-secrets.mjs` rule that `verify-course` applies).
    The message names the key, never the value.
  - Saving exam settings drops a `webhookSecret` an older editor left in
    `exam.json`, rather than carrying it into the next publish.


## [1.26.0] - 2026-10-02

### Added

- **Course settings picks the course's track by name.** "Accent colour"
  (a free colour picker defaulting to `#16a34a`, which is no category) is
  now **Track colour**: one button each for **PDI - Data Integration**
  (red), **BA - Business Analytics** (green) and **Architect** (blue),
  from the Content Manager's one list (`src/content/courseTracks.ts`,
  through `@app`). The colour is the course's category for learners, a
  dot beside its title and in the course switcher, never the colour of a
  button. A course still carrying some other colour is told so and asked
  to pick. **Needs Content Manager `c926cab`** (the list) or later.

### Changed

- **The award is a course accreditation, or certification at level 3.**
  Course settings names it from the course's level, through the Content
  Manager's `credential.ts`: the section is **Course accreditation**
  (levels 1-2, for completing the capstone and passing the exam) or
  **Certification** (level 3 only). "Certificate" is gone from the
  dialog. **Needs Content Manager `3b1c617`** or later.
- **The preview shows the learner app as it now looks**: Parchment,
  colour by role, the exam intake laid out like Contact Us with the
  Partner Program box and Partner ID. Picked up from the Content Manager
  at build time; nothing in the editor changed for it.

### Fixed

- **The installer finds the main Content Manager checkout, not a
  worktree.** Its "Find my Content Manager courses" search broke ties by
  PATH, alphabetically, though its comment said the first found wins, so
  `C:\Projects\pcm-060` (a worktree on a release branch) beat
  `C:\Projects\Pentaho-Content-Manager`. The installed editor opened the
  stale branch, where a Publish would have pushed its older exams over
  the rewritten ones. A git worktree (a `.git` file) now ranks below any
  main checkout, ties go to the order found (the named folder first,
  with the order spelled out because PowerShell 5.1's sort is not
  stable), and the install log names any worktree passed over. The
  first-run screen's own scan (`find_repo_candidates`) ranks the same
  way. The script gained `-ReportOnly` and `-Roots`, and
  `api/test_find_courses_script.py` runs it for real under Windows
  PowerShell; four of its seven tests fail on the old sort. The Exam
  Bank's copy of the search had the same fault (its `7e8bb90`).


## [1.25.0] - 2026-10-02

### Added

- **Link to page**, beside Go to → Link to tab. It lists every other
  page of the course in sidebar order (sub-topics indented) and writes
  `[Title](../<slug>/guide.md)` at the caret; selected text becomes the
  link text instead of the title. That path is the form GitBook and
  GitHub follow too, and it is written by the Content Manager's own
  `pageLinkMarkdown` (through `@app`), the module the learner app uses
  to follow the link, so the two cannot disagree about the rule.
- **Page links work in the preview.** A link to another page opens that
  page in the editor, as a click in the structure panel does. A link
  naming a page the course does not have shows with a wavy underline and
  a tooltip naming the missing slug, which is how a typo or a deleted
  lab surfaces before review. **Needs a Content Manager checkout that has
  `src/components/pageLinks.ts`** (its Unreleased entry): the editor
  imports it, so against an older checkout the build fails rather than
  quietly writing links the Engine cannot follow.
- **The sidebar's own icons, from the Pentaho insert menu.** *Icon —
  overview page*, *Icon — workshop* and *Icon — video badge* write
  `<span data-icon="…"></span>` mid-sentence, and the preview draws the
  learner sidebar's own marks (the Engine's `sidebarIcons.tsx`, through
  `@app`). For the pages that explain the sidebar, which used emoji the
  system font draws differently. **Needs a Content Manager checkout with
  `src/components/sidebarIcons.tsx`** (its `67b94c4`); `iconMenu.test.ts`
  pins the menu to the Engine's list.

### Changed

- **Parchment is the suite look**, token for token the Pentaho Exam
  Bank's: the paper stays warm, but the text is a dark slate, the lines
  near-neutral and the accent teal. Every part of it used to be a shade
  of brown. It is still the default, so an author who never picked a
  palette sees the change at once; one who picked Parchment keeps it and
  gets the new values.
- **Colour that means something**, in all eight palettes: violet for the
  AI (Rewrite, Review, Chat, AI Lab), green for making something new (New
  Course, Import, + Lab, + Page), blue for looking (Verify, Find), teal
  for Questions and Publish. Tints with coloured text and a coloured
  edge, so Save stays the one filled control. A dark token set and a
  light one, keyed off `.author-light`, so a pastel never lands on paper.
- **Each section of the course has a colour in the structure sidebar**:
  its heading (with a swatch), its labs' icons, and the open lab's tint
  and bar. Sub-topics take their section's colour. Six before a repeat
  (`SECTION_COLOURS`). The Exam Bank colour-codes its navigation the
  same way.
- A thin band under the header in the Exam Bank's three rail colours.
- The open lab's row took a hard-coded green from the Midnight palette
  in every theme; it now takes its section's colour, or the accent.


## [1.24.1] - 2026-09-22

### Changed

- **The wizard art carries the registered mark, and the header a red
  rule.** `Pentaho` is set with a superscript `®` on both the welcome
  sidebar and the header strip, and the header gains the brand-red rule
  under the wordmark that the Content Manager's installers already had.
  The sidebar field stays **black**: red on a Content Manager installer
  says which COURSE is being installed, and this is a tool, so it would
  be borrowing a signal that means something else.

  Only `nsis-header.bmp` and `nsis-sidebar.bmp` changed. `icon.ico` and
  the three PNGs are byte-identical — the wordmark appears on neither.

  Drawn by the Content Manager's `make-icons.py`, which gained a
  `--sidebar-field` flag for it: `--accent` had come to mean both the
  header rule and the sidebar colour, so no caller could ask for one
  without the other.


## [1.24.0] - 2026-09-21

### Changed

- **The Question Bank is the Exam Bank.** The other app renamed, so the
  strings an author reads renamed with it, and so did this side of the
  handover: `api/pqb.py` is `api/peb.py`, `/api/pqb` is `/api/peb`, the
  registry key it will look for is `SOFTWARE\Pentaho\ExamBank`, and the
  course travels as `PEB_COURSE`.

- **Both names are accepted on the way in and sent on the way out.**
  The search takes `Pentaho-Exam-Bank`, `Pentaho-Question-Bank` and
  `question_bank` as directory names and `exam_bank` or `question_bank`
  as the package inside, and a launch sets `PEB_COURSE` **and**
  `PQB_COURSE`. The rename moved two names on two different days, and a
  sibling checkout that is halfway through it would otherwise make the
  button go dead with nothing on screen to explain why. The overrides
  `PEB_REPO` / `PEB_INSTALL_DIR` read their `PQB_` spellings too.

  This does not save an **installed** 1.23.1, which carries the old
  search and cannot see a checkout renamed to `Pentaho-Exam-Bank`. The
  button needs this release installed to keep working.


## [1.23.1] - 2026-09-21

### Changed

- **The Questions button now says what actually happens, because the
  bank's side landed.** Since the Question Bank's `7c3147d` it reads the
  course it was launched with and opens on that course's pool, so the
  tooltip stops hedging about having to pick the course again. Two
  things it now says instead: only some courses have been adopted into
  the bank, and one that has not opens with a note on how to adopt it
  rather than an empty table - an empty bank the author was not warned
  about reads as a failed button. The round-trip sentence stays, and so
  does the test that fails if it turns into a promise: publishing back
  still regenerates `exam.json` from a fixed parameter list and would
  drop `intake`, which this editor owns.
- The launch target is unchanged and deliberately so. `run.bat` still
  starts the NiceGUI app the author sees, and it repairs the venv on the
  way; the React UI beside it is real but not yet the replacement. That
  swap comes with the bank's 0.4.0, noted at `_CHECKOUT_LAUNCHER`.


## [1.23.0] - 2026-09-21

### Added

- **A Questions button, next to Course, that opens the Question Bank on
  the course you are editing.** The exam pool has never had an editor
  here and never will: `exam.json` has two writers with disjoint keys -
  this editor owns the settings (pass mark, questions per attempt, the
  intake form), the bank owns `questions` - so two apps edit one file
  with no protocol between them and git reconciles the rare collision.

  It is a **launch, not an integration**. The editor spawns the bank
  with the course slug and the Content Manager root in the environment
  and stops being involved. Calling between the two was considered and
  rejected: this editor's port is assigned at launch, so the bank would
  have to discover a running editor rather than call one; it would make
  each app a runtime dependency of the other; and it would prevent no
  conflict the key contract does not already prevent.

  The bank is found in three places, the way `tools.py` finds node and
  git: an installed copy, then a checkout beside the other two repos,
  then nothing. **Nothing is a first-class answer** - the bank is a
  separate product on its own release cycle, so the button disables
  itself and says what the thing is rather than disappearing. It also
  names which copy it will open, because "why did my edit not show up?"
  should be answered by a tooltip rather than an investigation.

  The wording is deliberately modest and a test holds it there: the bank
  cannot publish back into a course yet - its exporter regenerates
  `exam.json` from a fixed parameter list and would drop `intake`, a key
  this editor owns - so questions come back as a file the author places.
  "Open the question bank for this course" is honest; "edit this
  course's questions" would not be.

### Fixed

- **A spawned app no longer inherits this backend's virtualenv.** Found
  by pressing the new button: the child got `VIRTUAL_ENV` and a `PATH`
  starting with the editor's `api/.venv/Scripts`, so the bank's launcher
  checked `import nicegui` against the EDITOR's interpreter, concluded
  its own environment was broken, and began rebuilding it. Nothing ever
  reached the port and the window closed by itself, which reads exactly
  like a button that does nothing. The venv variables are stripped and
  the venv's directories come off `PATH`; everything else passes
  through, because the bank wants the user's PATH and not a sanitised
  one.
- Windows rejects `CREATE_NEW_CONSOLE | DETACHED_PROCESS` as a pair, so
  the first version of the launch returned a 500 having started nothing.
  It now takes a new console - `run.bat` reports a venv repair and a
  silent window would make 40 seconds of work look like a hang - and
  asks to break away from the job object, falling back when the job
  refuses, so the packaged editor closing does not take the bank with it.


## [1.22.0] - 2026-09-19

### Added

- **Completion certificate settings** in the course dialog — the printed
  credential name, the topic list, the capstone line, the watermark, how
  many years it stays valid, and who signs it. The block was previously
  hand-edited JSON. A checkbox is the off switch: clearing it removes
  `completionCertificate` from course.json, and a course without the
  block offers no certificate.
- The section **withdraws itself for a course whose check is anonymous**.
  A certificate names its holder, so a course whose exam doesn't ask for
  one has nobody to certify — the try-it lab. Rather than offer a toggle
  that would silently produce nothing, it explains why and points at the
  intake setting that would change it. Keyed off the exam's
  `intake.collectCandidate`, not off a course id.

## [1.21.0] - 2026-09-18

### Added

- **Section pages, from the sidebar.** Each entry has a ↑ that makes it
  its section's own page (`<!-- topic-page: … -->`): the header then
  opens that guide while the chevron still expands the group, and the
  entry stops appearing as a duplicate row inside itself. The current
  page shows under the header with a § badge and a ↓ to demote it. A
  page that is replaced goes back into the list rather than dropping out
  of the course.
- **Contact Us settings** in the course dialog — recipient, heading,
  blurb, message placeholder and button label. `contact` was missing
  from `put_course`'s allowed keys, so before this the block could only
  be hand-edited and a dialog would have dropped it silently. The form
  is always a `mailto:` handoff, so no relay fields are offered; any
  `webhookUrl`/`webhookSecret` already in a course.json is preserved
  rather than edited.
- **Exam & results settings** (`GET`/`PUT /api/courses/{course}/exam`) —
  title, description, pass mark, questions per attempt, shuffle, the
  results webhook and secret, and the intake form that captures
  candidate details before the exam. `exam.json` had no editor surface
  at all. `questions` is never sent, so a partial save cannot wipe the
  pool; unknown keys are preserved. Rejects a pass mark outside 0–100,
  a `questionsPerAttempt` larger than the pool, and a plaintext `http://`
  webhook — results carry candidate details and the outbox retries.

### Fixed

- A structure save no longer churns the diff: a topic with sub-topics but
  no labs of its own gained a blank line on every write. Saves are now
  byte-stable.

## [1.20.0] - 2026-09-18

### Added

- **Sub-topics in the structure panel.** Each section header now carries
  indent (→) and outdent (←) buttons, so a topic can be nested under the
  one above it without hand-editing SUMMARY.md. Indenting rewrites
  `## Title` as `### Title`; the topic's labs and any sub-topics travel
  with it. Nesting is capped at one level (`MAX_TOPIC_DEPTH` in
  `src/topicTree.ts`) — the Engine parses `####` too, so raising it is a
  one-line change.
- Sub-topics are offered as placement targets when creating a lab, and
  the structure filter keeps a parent visible when only a nested row
  matches.

### Fixed

- **A structure save no longer destroys sub-topics.** `_parse_structure`
  matched `^##` only, so a `###` header parsed as nothing and
  `_write_structure` — which rewrites SUMMARY.md wholesale on every
  reorder, rename, delete and lab-create — silently dropped it, pulling
  its labs into the parent topic. Nothing in the app could produce a
  `###` before, so no existing course was affected, but any hand-authored
  nesting was lost on the author's next click.
- `<!-- topic-page: … -->` comments are preserved through a save rather
  than dropped, so a topic keeps its own page.
- Deleting a lab no longer flattens the tree: the prune rebuilt each
  topic without its `children`.
- `PUT /structure` validates labs nested under a sub-topic; they
  previously skipped the "lab exists on disk" guard.
- Reorder, rename and drag-drop address a topic by its path in the tree
  rather than a bare `[topicIndex, labIndex]`, which assumed exactly two
  levels.

## [1.19.1] - 2026-09-18

### Fixed

- **Inserting a block no longer throws the editor back to the top of the
  guide.** Insert a note half way down a lab and both panes jumped to
  line 1, losing the author's place - reported three times, and twice
  fixed somewhere that was not the cause. The frames say it plainly:
  clicking a menu takes focus off the textarea, and replacing the value
  of an unfocused textarea resets its selection to offset 0, so the
  `focus()` that puts the caret back scrolls offset 0 into view - the top
  of the guide - and the `setSelectionRange()` a line later moves the
  caret without moving the view back. Colour was mended in 1.19.0 because
  that one path happened to restore the scroll; the other eight did not.
  All of them now go through one `restoreCaret()`, which captures the
  position when the edit is made and re-asserts it *after* the focus:
  every insert block, both dialogs, the four inline format buttons, the
  colour palette, the per-heading tracking toggle, an AI rewrite and its
  reset.


## [1.19.0] - 2026-09-18

### Changed

- **Select a path, choose an image block, and the path becomes the
  image.** The obvious way to use those blocks was the one that did not
  work: paste the path into the guide, select it, pick Media → Image,
  and the selection went into the ALT slot while the src stayed a
  placeholder — so the filename had to be moved across by hand, which is
  the copy-paste the menu exists to save. A selection that looks like a
  path (one token, no spaces, an image extension) is now the source; a
  selection that reads like a caption still becomes the alt text.
  The test pins the direction of the guess: mistaking a sentence for a
  path gives a broken image, mistaking a path for a caption gives a
  slightly odd one, so the detection is deliberately narrow. A `#w=`
  size hint you paste is kept, and one you don't get the block's own.
  The same applies to **PDF** with a `.pdf` selection.


## [1.18.0] - 2026-09-18

### Fixed

- **The editor pane jumped while you typed.** The preview re-renders on
  every keystroke, and a re-render that changes its height moves its own
  `scrollTop`. The scroll link counted that as a gesture and mapped it
  back onto the editor — magnified roughly fourfold, because the markdown
  source is that much taller than the render. The view slid off the
  caret as the author typed and the next keystroke snapped it back:
  measured at **1341px from a single character**.
  The author's caret is the authority while they are editing, so the
  preview may no longer drive the editor within 400ms of a change. It
  still drives when the author scrolls it deliberately.
  This is the third attempt at this bug and the first with the mechanism
  actually in hand. The 1.17.0 fix was real but addressed a different
  path (a mouse click on a toolbar menu resetting both panes to the
  top), and pinning the view there made THIS one worse by widening the
  gap between view and caret.

### Changed

- **The 🖼 Image button is gone from the lab-action bar.** The Media menu
  already carries the image blocks, and two doors marked "image" a few
  centimetres apart is one too many. Nothing is lost: **paste or
  drag-drop still uploads**, which is how an image actually arrives from
  a screenshot tool, and that path writes the same `<figure>` the button
  did.
- **The toolbar is three rows, one question each**: GO TO (where to go),
  FORMAT (act on the selection), INSERT (add something new). It was one
  scrolling row, so whichever control you wanted was often past the
  right-hand edge. Each row still refuses to wrap — free wrapping is
  what once stacked these into six rows and put 249px of chrome above
  the textarea; three deliberate rows come to 158px.


## [1.17.0] - 2026-09-17

### Added

- **Nav button**, beside Go to → Outline: every jump target in the lab
  in one list — headings *and* tabs, in document order — writing
  `<a class="pcm-btn" href="#…">`. One list because "where can I send
  the reader" is one question, and splitting it would make the author
  remember which kind a section is.
  **It writes a link, not a `<button>`.** A bare `<button>` in a guide
  renders and does nothing: the Engine only wires the ones carrying
  `data-launch` or `data-graph`. That is the trap of writing one by
  hand, and it is why this exists as a menu entry. The heading anchor
  comes from the Engine's own `headingAnchorId`, imported rather than
  mirrored.

### Fixed

- **Applying anything from the toolbar jumped the editor to the top of
  the guide.** Clicking a menu with the MOUSE moves focus out of the
  text area and back, and both panes came back at zero — apply a colour
  half way down a lab and you lost your place. Measured: scroll 1200 →
  0, preview 319 → 0. Now every programmatic edit restores the scroll
  position after the focus round trip, so it holds exactly. It affected
  every toolbar action, not just colour; it went unnoticed because a
  programmatic test never changes focus and so never reproduces it.


## [1.16.0] - 2026-09-17

### Added

- **Undo — `Ctrl/Cmd+Z` — which the editor did not have.** This was
  meant to be a small thing: record the edits React assigns (a toolbar
  insert, a colour) and leave typing to the browser, whose own undo is
  better than any re-implementation. Measuring killed that plan. Press
  three keys in the text area, press Ctrl+Z, and all three stay: a
  controlled textarea has its value reassigned on every keystroke, and a
  value the page sets is not an edit the browser has history for. There
  was never a native stack to protect — there was no undo at all.
  So the history is the editor's now, typed and programmatic alike, with
  one rule that makes it an undo rather than a tape recorder:
  consecutive typed changes coalesce into one step, while a toolbar
  action never coalesces, because it was one deliberate act. A lab
  switch clears it — the previous document's history must never be
  applied to this one.
- **🎨 Colour**, beside bold and italic: select text, pick a swatch.
  Seven colours plus **None**, which actually removes the colour —
  picking a second replaces the first rather than nesting it, and a
  selection works whether you grabbed the words or the whole span. The
  swatches are theme tokens rather than hex, so a colour stays legible
  in both learner themes; `0.4.54` in the Content Manager is the half
  that defines them, and says why.

### Changed

- **Parchment is the default editor theme**, replacing Midnight. Only
  affects a machine that has never chosen one — the preference is
  remembered, so an existing choice is untouched.


## [1.15.0] - 2026-09-17

### Added

- **Link to tab**, beside Go to → Outline. It lists the tabs in the lab
  by name and writes `[Troubleshooting](#tab-troubleshooting)`. Both
  menus answer "where in this guide", and both have to read the guide to
  build their list, which is why this sits there rather than in the
  Block menu with the plain Link. Offering the tabs by name is the whole
  point: the anchor is derived from the title, and an author guessing
  the slug finds out whether the guess was right at review time. The
  Content Manager's `0.4.53` is the half that makes the links resolve,
  including links to a tab nested inside another tab.
- **🔍 Find** in the lab-action bar. Find & replace has been here since
  1.2.0 on Ctrl/Cmd+F and nowhere else, so an author who did not already
  know it existed had no way to find out — and asked for a feature the
  editor had shipped weeks earlier. A binding is not a feature until
  something on screen says so.

### Changed

- **Tracking is one menu at two scopes**, in the lab-action bar:
  *this lab* (what ☑ Tracking always did) and *this heading* (which
  arrived in 1.14.0 filed under the Heading insert menu, where a toggle
  never belonged — that menu writes new markdown, this one changes what
  is already there). It reports through the status line now rather than
  an alert box.
- **The insert menus are ordered and categorised deliberately**, and
  three were not. Headings ran H2, H3, then H1 — now largest first.
  **PDF** was declared after the entire Block group, so it surfaced last
  in the Media menu behind three image-alignment variants; Media now
  runs images, then videos, then the PDF, with the alignment three
  reading left, centred, right as they do in the Text menu.
  `toolbarOrder.test.ts` pins all of it, and asserts every group is
  declared in ONE run — the structural rule that catches the next stray
  before anyone reads a menu to find it.


## [1.14.0] - 2026-09-17

### Added

- **Tracking on/off for one heading**, in the Heading menu. Put the
  cursor on a `##` or `###` and it adds or removes that heading's step
  checkbox — the same toggle the page-level ☑ Tracking button is, at the
  heading level, which is the point: writing an untracked heading from
  the menu only helps at the moment you type it, and "this
  Troubleshooting section should not be a step" is a thought you have
  while reading a guide that is already written. It acts on the line the
  cursor is ON, never the nearest heading above — in a long guide the
  cursor is usually in prose, and an author who meant a heading three
  screens up would not see what changed.
  It refuses, and says why, on the three headings that never had a
  checkbox to remove: an H1, an H4 or deeper, and a `###` that is really
  a **tab title** inside a `::: tabs` block. That last one is not
  hypothetical — the template workshop's Troubleshooting is exactly such
  a tab, so it was the first thing the toggle was tried on, and without
  the guard it wrote the marker into the label the learner clicks.
- **Headings that are not steps.** The Heading menu gained **Section
  (H2, untracked)** and **Sub-section (H3, untracked)**, which write
  `## Troubleshooting <!-- no-step -->`. The section renders normally
  and keeps its anchor and its place in "On this page"; it carries no
  checkbox, takes no step number, and does not count toward the total.
  Troubleshooting is the case it exists for — reference material in one
  course and a real step in another, so the Engine's existing
  exclude-by-name list could never have covered it. Both entries reach
  the command palette automatically, because that is generated from the
  same registry rather than a second list.
- **Title (H1, mid-guide)** in the same menu, labelled for where it
  works: an H1 at the very top is stripped, since the guide header
  already shows the lab title from `manifest.json`. It is never a
  tracked step either way — only `##` and `###` are.

### Fixed

- **A save stamped `stepCount` too high on any lab with a reference
  section.** `count_steps` counted "Lab Files" and "Verify your work",
  which the Engine has never drawn a checkbox for, so a four-heading lab
  with a Lab Files section was stamped `4` while the learner could tick
  three — and the progress bar finished at 3 of 4. This copy is the one
  that reaches most manifests, because the editor stamps on every save.
  Three of the four implementations of that rule were wrong; the
  Content Manager's `0.4.51` fixes its two and unifies the Engine on a
  single source-derived decision. **Labs already saved keep the old
  number until the next save re-stamps them.**


## [1.13.1] - 2026-09-17

### Changed

- **The preview's rendering layer is called the Engine.** The status line
  reads `Engine v0.4.50` where it said `renderer`, and the word changed
  everywhere the project uses it — comments, docs and test names, in both
  repositories (Content Manager `1e5d15a`). Nothing that anything imports
  was renamed: `GuideRenderer` keeps its name. Three places kept the old
  word on purpose — the SVG graph renderer, which is a genuinely
  different thing; course content and video narration, which are
  learner-facing rather than project vocabulary; and released changelog
  entries, which record what was said at the time.

### Fixed

- **The Rewrite button stayed on "↺ Reset" after a save.** Rewrite a
  passage, save it, publish it — and the button still offered to put the
  original back. `lastRewrite` was cleared by a manual edit and by
  switching lab, but not by saving, so a rewrite followed straight by
  Ctrl+S left the undo live against text already written to disk and
  pushed. Pressing it then would have quietly reintroduced the old
  wording as an unsaved change. Cleared on a SUCCESSFUL save only: a save
  that failed wrote nothing, and Reset is still exactly what an author
  might want next — put the original back and save that instead.


## [1.13.0] - 2026-09-16

### Changed

- **The editor stops vendoring Node and git; the Content Manager ships
  both.** They arrived in 1.9.0 and were 177 MB of a 287 MB payload —
  two copies of files the learner app installs anyway, since it is the
  one-time install of the pair and already vendored MinGit for its own
  course sync. It now vendors Node too, and `api/tools.py` looks there
  between the bundle seam and PATH. The installer drops from 75 MB to
  about 35, and a build from roughly nine minutes to three, because
  almost all of that time was NSIS recompressing the same 287 MB on
  every build.
  **The version is why Node belongs over there rather than here:** the
  editor scaffolds and verifies by running that repository's scripts,
  and `verify-course.mjs` imports a TypeScript module directly, so it
  needs the Node 24 that repository's own `.nvmrc` pins. One copy, owned
  by the repo that sets the requirement, cannot disagree with the
  scripts it runs — two copies already had, in 1.9.0.
  Nothing is lost on a machine whose Content Manager predates this:
  PATH still answers, and the first-run screen still names the four
  buttons that go dark without Node. `/api/setup` now also reports
  **where** each tool came from — bundled, the Content Manager's, or
  PATH — because "the Content Manager's" disappears if the learner app
  is uninstalled, and that is worth being able to see.
- The upgrade clears the 177 MB of runtimes a 1.9.0–1.12.0 install left
  behind. Nothing in this build writes that directory, so nothing in it
  would have removed it either, and an uninstaller cannot delete a tree
  it never shipped.


## [1.12.0] - 2026-09-16

### Added

- **Left-aligned** joins Centred and Right-aligned in the Text menu. It
  is the default alignment, which is exactly why it was missing — and
  why it was needed: its job is taking a paragraph back OUT of one of
  the other two, and without it the only way out was deleting the markup
  by hand.
- **XML and HTML are separate entries in the Code menu.** One grammar
  still highlights both — `html` is an alias of `xml` — but the label
  and the badge are what an author and a learner actually read, and a
  PDI transformation step and a snippet of page markup are not the same
  thing. The registry lives in the Content Manager, so the change is
  there; both halves of the two-repo contract still pass.


## [1.11.0] - 2026-09-16

### Changed

- **The install stops to tell you whether it found your courses.** The
  "Find my Content Manager courses" component used to print a line into
  a details pane nobody reads and move on; now it reads the hint back
  out of the registry — from the 64-bit view, the one the app itself
  reads — confirms the folder really holds a `courses/`, and shows the
  answer. That read-back is the check that would have caught the bug
  this component shipped with: a 32-bit installer's PowerShell writes
  HKLM into WOW6432Node, so the scan succeeded, the install said so, and
  the editor read an empty key and asked on first run anyway. An exit
  code says the script thought it worked; only reading the value back
  says it did. All three outcomes — connected, nothing found, recorded
  but empty — are reported, and every dialog is behind the same guard,
  because an unattended install that stops on a dialog is one that never
  finishes.


## [1.10.0] - 2026-09-16

### Changed

- **No splash on a normal start.** The window stays hidden while the
  backend comes up and opens onto the editor already drawn — the learner
  app has no startup screen, and the author should not be able to tell
  which of the two has a server behind it. The backend answers in about
  1.4 seconds from cold on this machine, which is too short to be worth
  narrating. Nothing was deleted: the splash still loads and still polls,
  and it still holds the diagnostics, the restart button and the log —
  it is shown only when it has something to say. Three paths reveal the
  window, and the third is what makes the first two safe: a beat after
  the splash hands over to the app, at once when it fails, and
  unconditionally after two and a half seconds by a watchdog that asks
  nobody and knows nothing about the backend.
- **A fast build for iterating: `npm run dist:fast`.** A full build was
  526 seconds, and 516 of them were NSIS compressing 287 MB of vendored
  Python, Node and git into a 75 MB installer with solid LZMA. Cargo is
  five seconds of it and the UI seven, so nothing about the code was
  ever the problem. The fast build swaps the compressor for zlib, which
  trades installer size for turnaround; `npm run dist` is unchanged and
  stays the one that ships.


## [1.9.1] - 2026-09-16

### Fixed

- **Uninstalling deleted the author's settings.** The uninstall page
  offers to remove the application data, and the installer template — the
  learner app's, adopted wholesale in 1.8.0 so both install the same way
  — ticks that box by default. For a learner it is the right default:
  the folder holds course progress, and a reinstall means starting over.
  Here it holds the LLM provider, the model and the path to the Content
  Manager checkout, so an uninstall on the way to a newer build threw
  away configuration nobody had asked it to touch, and the author found
  out at the first-run screen. Unticked by default now; anyone who wants
  a clean slate can still ask for one. Pinned by
  `src/installerTemplate.test.ts`, because re-syncing the template from
  the app would restore the old default without a word.


## [1.9.0] - 2026-09-16

### Fixed

- **The AI review showed raw JSON instead of findings.** One finding in
  twelve quoted a Windows path with an unescaped backslash, `json.loads`
  rejected the entire document, and the panel fell back to printing the
  model's answer at the author — losing every anchor, mark, jump and
  Apply button the review had earned, for one character. Parsing is
  forgiving now: it repairs the two mistakes models actually make (a lone
  backslash, a trailing comma) and, failing that, reads the findings one
  object at a time, so a malformed finding costs only itself. The prompt
  also asks for valid JSON, which reduces how often any of it is needed.
- The uninstaller removes the bundled runtimes, the provisioning scripts
  and the machine-wide registry hint it wrote. The author's settings in
  `%APPDATA%` stay, deliberately — that is what lets a reinstall come
  back already configured. (Not actually true in this release: the
  uninstall page's own checkbox deleted them anyway. Fixed in 1.9.1.)

### Added

- **The installer is self-contained, and asks what to install.** It now
  carries its own Node and git alongside its own Python, so a Full
  install scaffolds, verifies and publishes on a machine that has
  neither — `api/tools.py` already preferred a bundled copy over PATH,
  which is the seam this fills. The wizard gained the Content Manager's
  components page: **Full** and **Minimal (app only)**, with the bundled
  runtimes shown read-only because they always ship, exactly as MinGit
  does over there. What a component toggles is an ACTION, not a payload —
  NSIS packs every section into the exe whether it runs or not, so a
  components page cannot shrink a download, only two separate installers
  could.
- **The installer looks for your courses.** The Full install's "Find my
  Content Manager courses" component scans the usual roots and records
  what it finds, so the first launch opens straight into the courses
  instead of asking. It writes to HKLM rather than the settings file,
  and that is forced: an elevated installer's `%APPDATA%` belongs to the
  elevating account, which on a managed laptop is an admin who will
  never run the editor. The app treats it as a hint — below the
  environment variable and below the author's own saved choice, and
  ignored when it points at a folder that has since moved.
- **Optionally installs Ollama**, the default provider and the only one
  that keeps a lab guide on the author's machine. Only if missing, and
  it pulls no model: that is a multi-gigabyte decision for Settings,
  where the sizes are visible.
- **A header pill for the Content Manager checkout**: which one, and
  whether it has moved on without you. The editor writes into a
  repository other people publish into, and nothing said so — you could
  spend an afternoon rewriting a guide that was replaced upstream this
  morning and find out at Publish, or not at all. It fetches once on
  load and then only when clicked, because `behind` cannot be known
  without asking the remote and asking costs a round trip on a VPN that
  may not be up. Every unusable state — no git, not a checkout, no
  upstream, unreachable remote — is a state the pill renders rather than
  an error that interrupts editing.


## [1.8.0] - 2026-09-16

### Added

- **The first-run screen offers the checkouts it can find**, instead of
  asking for an absolute path from memory. It scans the obvious roots one
  level deep — the sibling directory, `C:\Projects`, the usual clone
  folders under the home directory — for anything holding a `courses/`,
  and lists what it finds; one with the authoring scripts sorts above a
  content-only clone, which is labelled as editing-only rather than
  hidden. Scanning happens **only when the editor is lost**: the endpoint
  is polled at every boot, and one that knows where its courses are has
  no reason to go looking. It takes about a tenth of a second here.

### Fixed

- **The desktop shell's splash no longer hangs in front of a working
  app.** Its readiness probe sent bare LF line endings, which are not
  HTTP: uvicorn's httptools parser — pulled in by the
  `uvicorn[standard]` extra this app vendors — answered every probe with
  400 Bad Request and logged "Invalid HTTP request received", so
  `server_ready` never went true and the window sat on "Starting the
  bundled Python runtime" forever. The backend was up and healthy the
  whole time; curl got a 200 and the UI rendered fine in a browser, which
  is exactly why it survived verification. Inherited from the sibling
  app's shell, where the identical code works because that app vendors
  plain `uvicorn` and its pure-Python parser tolerates bare LF.
- **`index.html` is never cached.** Its asset references are
  content-hashed, so a cached copy outlives the files it points at — and
  after an upgrade a webview holding the old one asks for a bundle that
  install deleted, which is a blank window and a 404 in a console nobody
  opens. Met in the flesh while verifying the screen above: a stale index
  served a JS file that no longer existed, and the feature looked broken
  when it was not.


## [1.7.2] - 2026-09-16

### Changed

- **The icon generator tie to the Content Manager is cut.** The app icon
  and the wizard bitmaps are committed artifacts now, and nothing in this
  repo generates them — so building needs no icon tooling and no reach
  across. They are still drawn by that app's generator, which owns the
  brand, but on demand and by hand: `desktop/README.md` carries the exact
  recipe for the day the brand moves. Copying ~340 lines of drawing code
  here was the alternative, and a second drawing of a brand that has
  already been revised once diverges on the next revision.
- **Built installers land in `dist/` again, like every other app in the
  suite**, and the Vite bundle moved to `ui/`. They had been sharing
  `dist/`, which is why the installer briefly collected to `installers/`
  instead: Vite empties its own output directory on every build, so an
  installer collected there would be deleted by the next `npm run build`
  — and before that, it was packaged INTO the next installer. The sibling
  apps never hit this because their UI builds to `frontend/dist`, leaving
  the root free. Renaming the bundle is what makes `dist/` mean here what
  it means everywhere else.


## [1.7.1] - 2026-09-16

### Added

- **The installer wears the suite's wizard art.** It has always been an
  NSIS install like the other PDC-Demo apps, but with Tauri's stock grey
  wizard while they show the black Pentaho header and sidebar — so the
  first thing an author saw looked borrowed. The bitmaps are drawn by the
  Content Manager's own icon generator, called as a subprocess with the
  editor's pencil badge, its own title and its own sub-line. Two flags
  were added over there rather than a second drawing of the brand here
  (`--out-dir`, `--subtitle`): the brand has moved once already, and one
  composition is the whole reason the badge system works.


## [1.7.0] - 2026-09-16

### Added

- **Apply a review finding with the AI.** A located finding gets an
  "Apply with AI" button: it selects the markdown block the quote sits
  in and runs the ordinary Rewrite over that block, with the reviewer's
  own issue and fix as the instruction. Deliberately the long way round
  rather than a one-click patch from the review's own output - the
  reviewer is the least reliable thing in the editor, so applying goes
  through a second call, over a passage you can see selected, landing in
  the buffer under the same one-level undo as every other rewrite.
  Nothing is saved. The feedback loop closes itself: once applied, the
  quote stops matching and the finding reports as *fixed since the
  review ran*.
- It cannot reach beyond the block, and does not pretend to. A finding
  whose fix is "add a link at the end of the page" is not a rewording
  problem; those stay a job for the author, which is why the panel still
  leads with the quote and the jump.

### Fixed

- **The docs grounding is reference material, not raw material** —
  everywhere, now, rather than at the one endpoint where it was caught.
  It used to be appended to the END of every prompt, which is where a
  model looks for the thing it was asked to work on. That cost two bugs:
  a review reporting a *Critical* problem with the "Relevant Pentaho
  documentation" section of a lab that had no such section, and then —
  found by the very first use of Apply — a rewrite that wrote 4,000
  characters of documentation links and a Google Cloud SDK URL straight
  into a guide. The first was patched in place; the second proved that
  was the wrong fix. Prompt assembly is now one function
  (`core.grounded_prompt`): instructions, then the grounding labelled
  REFERENCE ONLY, then the content fenced and last. All four grounded
  call sites use it — rewrite, review, lab generation and import.


## [1.6.0] - 2026-09-16

### Added

- **The editor installs.** A Windows installer (`desktop/`, Tauri shell +
  vendored Python, the recipe the PDC-Demo suite already uses) starts the
  editor's own server on a free port and points a webview at it. The app
  inside is unchanged, so the packaged and development builds cannot
  drift. It removes the venv, the `pip install`, the two terminals and
  the IPv4/IPv6 port trap — the whole setup wall in front of an author on
  a corporate laptop, who can perfectly well install tooling but should
  not have to stand up a Python environment to write a lab guide.
- **A first-run screen.** The courses are not bundled and never will be:
  they belong to the Content Manager, and the editor edits that
  repository in place. So an installed editor asks where the checkout is,
  validates it, and remembers. It also says what the machine is missing
  — Node.js costs New Course, New Lab, Import and Verify; git costs
  Publish — once, up front, instead of four features failing later in
  four different ways. Neither is bundled, and without them the editor
  still opens, edits, saves, previews and runs its AI actions.
- **The preview's renderer version is on screen**, beside the editor's
  own. It only matters once installed: the Content Manager's renderer is
  compiled in at build time, so a packaged editor can be previewing with
  an older renderer than the checkout it is editing. That drift was
  previously invisible, and "the preview doesn't match the app" is the
  exact bug the shared renderer exists to prevent.

### Fixed

- **The production bundle ran for the first time, and crashed.** Two
  Reacts: the preview imports the Content Manager's source through
  `@app`, and a bare `import React from "react"` in those files resolves
  against THAT repository's node_modules, so the bundle carried the
  editor's 19.3.0 and the app's 19.2.5. Two copies means two hook
  dispatchers and the second is null - the packaged app opened to a blank
  window on `useState`. Invisible for as long as the editor only ever ran
  from the dev server, which resolves both to one copy. `npm run build`
  was treated as the check that the cross-repo wiring holds; nobody had
  ever RUN the artifact. Fixed with `resolve.dedupe`, and pinned by a
  test over the config itself.

### Changed

- **The editor's own files moved out of the code directory** when it is
  not writable (`api/paths.py`): settings and the publish cache resolve
  to `%APPDATA%` for an install, and stay exactly where they were —
  `api/settings.json` — in a checkout. An install directory that is never
  written to is one the uninstaller can remove completely.
- **A missing courses directory no longer kills the backend at import.**
  It used to raise, which from a checkout is a typo you fix in the shell
  you just used, and from an installed app is uvicorn dying before the
  window opens and the author being told the API is unreachable. It is
  now reported through `/api/health` and `/api/setup`, and the editor can
  be re-pointed while it runs.
- Verify and New Lab go through the tool resolver too. They built their
  own `subprocess.run(["node", ...])` and so would have ignored a bundled
  Node and failed with a FileNotFoundError instead of the message that
  says which features still work. Found by running Verify against the
  installed app rather than trusting that one call site was all of them.
- An unknown `/api/...` path answers 404 rather than the SPA. With the UI
  mounted, the catch-all was handing index.html back with a 200, so a
  mistyped endpoint surfaced as a JSON parse error somewhere else
  entirely.
- `node` and `git` are resolved through one module that prefers a bundled
  copy and falls back to PATH — the shape the Content Manager already
  uses for the MinGit it ships — so vendoring either later is a directory
  and no code change. The errors name what still works without them.
- Two more version carriers (`desktop/package.json`,
  `desktop/src-tauri/tauri.conf.json`), so the installer cannot ship a
  version the app denies. Six in total, all checked.
- Built installers are collected to `installers/`, not `dist/`. The rest
  of the suite collects to `dist/`, but here that is the Vite output and
  staging packages it as the UI - so the 1.5.0 installer shipped a 29 MB
  copy of itself inside `app/dist/`. Found by listing the artifact, which
  is why that step is in the build's own README.
- The uninstaller removes the resource trees wholesale
  (`desktop/src-tauri/nsis/hooks.nsh`). NSIS deletes the exact file list
  it installed, and the UI's filenames are content-hashed - so one
  upgrade leaves an orphan bundle behind, and an orphan keeps the install
  directory alive forever. Proven by the suite's marker experiment:
  install, plant files in the state folder, uninstall, and confirm the
  install directory is completely gone while the state is untouched.


## [1.5.0] - 2026-09-16

### Added

- **The AI review is marked in the source, anchored to the text it
  quotes.** It was the last panel left printing prose for the author to
  go and find — Verify had gone panel → line → exact span across 1.3.0
  and 1.4.0 without it. It could not follow the same route: the verifier
  reports a line because it measured the file, while a model asked for
  one guesses, and a confident squiggle under an innocent line is worse
  than none. So the model is asked for the TEXT instead, copied verbatim,
  and the editor finds it in the buffer. Each located finding underlines
  its quote (dots, where Verify's are dashes — a verdict and an opinion
  should not look alike), colours the gutter number, and carries its
  issue and fix in the tooltip; the panel lists them as rows, and
  clicking a quote jumps to it and selects it.
- **A finding whose quote is not in the guide is listed, never marked.**
  The anchor is also the check: a fabricated quote matches nothing, so it
  lands under "couldn't be found in the guide — check these by hand"
  rather than underlining whatever was nearby. It earned its place on the
  first live run, catching a *Critical* demand to delete a section that
  existed only in the review's own prompt.
- Findings are re-anchored to the live buffer on every keystroke, so one
  you have just fixed reports itself as **fixed since the review ran**
  instead of pointing at text that is gone. Verify, which reads disk,
  still needs its "lines may have moved" warning; this does not.

### Fixed

- **The docs grounding is no longer reviewed as part of the lab.** It was
  appended after the guide, so the two ran together into one document and
  the review reported problems with the Pentaho documentation block —
  quoting it, and asking the author to delete it. The grounding now comes
  before the guide, and the guide is fenced between explicit markers.
- **The 1.2.0 entry below, which the bump script had mangled.** Its notes
  said find & replace takes a plain substring "because guides are full of
  `**`, `[`, `(`, `` `$` `` and `` `|` ``" — and the ``$` `` in that list
  was expanded by `String.replace`, which reads it as "everything before
  the match". A second copy of this file's header was spliced into the
  middle of the sentence, and it has been in every release since. The
  cause is fixed in the Content Manager's shared machinery (`798f91f`),
  where the notes are now written by a replacement function that
  interprets nothing.

### Changed

- Verify's marks and the review's are merged in one tested pass
  (`lineAnnotations.ts`) rather than twice inside the editor component,
  where a line carrying both could be underlined by one pass and left
  untitled by the other.


## [1.4.0] - 2026-09-15

### Added

- **Verify underlines the exact text, not the whole line.** The squiggle
  now goes under the fence *tag* rather than the fence line, and under
  one `<dfn>…</dfn>` of several rather than the line carrying them all —
  a line with two unknown terms gets two underlines. Line granularity
  was the ceiling of what the verifier reported, not a choice; needs
  Pentaho Content Manager 0.4.49 or later, and against an older one it
  falls back to marking the line.


## [1.3.0] - 2026-09-15

### Added

- **Verify marks the line.** It used to print into a panel and leave you
  to find what it meant: now a flagged line gets a squiggle and a
  coloured gutter number, with the message on hover. Problems that belong
  to no line — a manifest metric, a SUMMARY link — are counted separately
  above the editor, so a guide never looks clean in the gutter while
  Verify is still reporting failures. Needs Pentaho Content Manager
  0.4.48 or later, whose verifier reports `path:line: message`; against
  an older one nothing breaks — every problem simply lands in the
  not-tied-to-a-line count.
- **The markdown source is colour-coded** with the same hues as the
  insert menus - a heading is blue in the toolbar and blue in the source,
  Media cyan in both, code green in both. Switchable from the Theme menu.
- **Line numbers, a current-line band, and fence matching.** The verifier
  and the AI review report problems by line, and there was no way to find
  line 74. Inside a fenced block both markers light up; an unclosed fence
  lights only its opener, which is the tell.
- **A command palette over every insert block**, on `Ctrl/Cmd+/` or
  `Ctrl/Cmd+Shift+P`. Type, arrow, Enter. The insert row is ten menus
  over thirty-six blocks, and below about 1100px it wrapped and pushed
  its last entry out of sight behind a scroller nobody finds. Commands
  come from the same registry and run through the same insert path as
  the menus, so the two cannot drift.


## [1.2.0] - 2026-09-15

### Added

- **Scroll sync between the editor and the preview.** Guides run to
  thousands of words; you scrolled one pane and then hunted for your
  place in the other. Proportional, both ways.
- **Find & replace, on Ctrl/Cmd+F.** There was none, so every text sweep
  meant opening the lab in a second editor - which is precisely how an
  afternoon's work went over the side on 2026-09-03. Plain substring
  rather than regex, because guides are full of `**`, `[`, `(`, `$` and
  `|`. The browser's own Ctrl+F is suppressed on purpose: it searches the
  rendered page, so it finds the preview and the sidebar and never the
  markdown you are editing.
- **A filter over the structure tree.** Courses run to eighteen entries
  and the only way to reach one was to read the list. Dragging is off
  while a filter is active: a drop lands relative to the labs you can
  see, and with rows hidden that is not where you think it is.
- **Six more editor palettes** beside the original two - Ocean, Ember on
  the Pentaho amber, Forest, Plum, Parchment for glare, and Contrast for
  small or dim VM screens. Old settings migrate rather than reset.
  Measured, not eyeballed: body text runs 13:1 to 21:1 in all eight and
  the muted tone never drops below 5.3:1. The PREVIEW stays light and
  dark only - it simulates what a learner can actually have, and that is
  its whole job.
- **A hue per insert family.** The insert row carries ten menus whose
  labels are the same size, weight and colour, so finding "Media" meant
  reading all ten. Each family now has a marker under its label, the same
  hue on its hover and on the top edge of its open popover. Decoration
  only - the label still says which is which.


## [1.1.0] - 2026-09-15

### Changed

- **Vite declared as `^8.3.0`, matching the Content Manager.** Both
  repos asked for `^8.0.10` and resolved on their own, which had put the
  editor on 8.3.0 and the app on 8.1.5. The preview imports 11 modules
  from the app through the `@app` alias, so the same source was being
  bundled by two different Vite versions - a weak footing for a preview
  whose whole job is to match what the learner sees. The resolved
  version here does not move; the declaration catches up to it.

### Fixed

- **The bump script's machinery now comes from the Content Manager.**
  `<PCM>/scripts/lib/version-carriers.mjs` holds the line-ending-safe
  I/O, the lockfile guard, the changelog promotion, the report and the
  CLI shell; what stays here is the carrier list, which is the part that
  genuinely differs. It replaces a second copy of the same sixty lines
  that had already diverged from the app's. A bump therefore needs the
  Content Manager present - the one operation here that otherwise touches
  only this repo - and says so plainly if it is missing.
- **`npm run version:check` and `npm run bump` work again.** Both called
  `scripts/bump-version.mjs`, which stayed behind in the Content Manager
  during the split, so each failed with `MODULE_NOT_FOUND` - the editor
  had a version and a changelog and no working way to move either. The
  script is ported, and it also checks `package-lock.json`, which the
  app's version does not: the app's lock read 0.4.41 while the project
  shipped 0.4.46 and nothing noticed, because nothing was looking.
- **The "can't reach the API" splash printed commands that no longer
  work.** It still said `cd editor/api` and a bare `uvicorn`, paths from
  before the editor became its own repo - so the one screen whose entire
  job is telling you how to recover sent you to a directory that does not
  exist. It now offers `start-editor.ps1` first, then the by-hand form,
  and how to create the venv if there isn't one.
- **Stale pre-split paths swept out of the docs and comments.** README,
  CLAUDE.md, four API docstrings and five frontend comments still
  described `src/author/`, `editor/api/`, `vite.author.config.ts` and
  `npm run author`. The README also listed drag-and-drop reordering,
  course/lab metadata forms, in-editor new course, image upload and a
  files manager as "not yet" - all four had shipped.


## [1.0.0] - 2026-09-15

First version the editor has carried of its own.

Not a rewrite and not a feature release: the number marks the point the
editor stopped being a mode of the learner app and became a product with
its own lifecycle. It had already grown its own name, icon, favicon,
Desktop shortcut, backend and repo guide, and it is the tool 13 courses
and 226 guides were written in. What it lacked was a version, so a
release cut for editor-only work was still built and installed as a
learner-app release that no VM would ever receive.

### What it does as of 1.0.0

- **Structure** — course tree with drag-to-reorder, add lab/page, an AI
  lab generator, rename and delete.
- **Editing** — markdown textarea with a live preview that renders a lab
  *exactly* as the learner app does, sharing the renderer rather than
  imitating it.
- **Insert** — headings, callouts, lists, text spans, media, code fences,
  tables, tabs, and the Pentaho blocks (launch buttons, graph buttons,
  environment-check panels).
- **Tables** — a builder for shape and per-column alignment, and a tidy
  command that re-pads the table under the cursor.
- **Callouts** — every kind the renderer understands, a dialog for the
  title strip, and multi-line selections that stay inside the quote.
- **Navigation** — an outline of the lab's headings that ignores
  headings inside code fences.
- **Assets** — image upload, paste and drop, named by timestamp.
- **Course** — settings, welcome-page editor, import from PDF/DOCX/PPTX,
  glossary and exam files.
- **AI** — rewrite, review and generate, grounded against the docs.
- **Verify** — the course checker, run against the live tree.
- **Publish** — commit and push the authoring repo, then publish the
  course to the distribution repo VMs sync from.

### Known limits

- Runs from source (`scripts\start-editor.ps1`); there is no installer.
- The preview shares 27 modules with the learner app. That is deliberate
  — it is what makes the preview truthful — but it means the editor
  cannot currently be built without the learner app's source tree.
