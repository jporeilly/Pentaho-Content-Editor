# Editions

One code base, an editor for each product's courses. The Content Manager
builds as editions (its `docs/EDITIONS.md`), and the editor follows the
same switch: an editor, the Engine inside it and its backend are always
one edition.

| Edition | Editor | Writes courses for |
| --- | --- | --- |
| `pentaho` (the default) | Pentaho Content Editor | Pentaho Content Manager |
| `kilnmark` | Kilnmark Content Editor | Kilnmark Content Manager |

## The switch

`VITE_PCM_EDITION` names the edition. Empty means the default. A name
that is no edition stops the build, the tests or the backend: nothing
falls back to another edition.

| Half | Reads it in | Chooses |
| --- | --- | --- |
| The pages | `vite.config.ts`, `src/edition.ts` | `src/editions.ts`: names, the toolbar's product group, the form examples |
| The Engine in the preview | the manager's `src/edition` | the learner app's words, tracks and colours |
| The backend | `api/edition.py` | identity, folders, the manager and exam bank it looks for, the publish target, the prompts |
| The manager's scripts | passed by the backend (`core.script_env`) | the scaffolder's tracks and marker, the checker's rules |

Run something as an edition:

```powershell
node scripts/with-edition.mjs kilnmark npx vitest run
.\start-editor.ps1 -Edition kilnmark -CoursesDir D:\kilnmark-courses
```

An installed editor has no shell to set a variable in. The installer
build writes the name into the staged backend as `api/edition.txt`
(`desktop/scripts/stage-app.ps1`), and refuses to stage pages that were
built as another edition.

The pages ask the backend which edition it is (`/api/health`) and load
no course from a backend of another.

## The rule

**Never write a product's name into a component, a route or a prompt.**
Add a field to `src/editions.ts` or `api/edition.py` and read it from
the edition. Three checks hold this:

- `src/edition.test.ts` counts code lines under `src/` that name a
  product outside the edition data. The count is 0.
- The same file checks every word an edition carries, and every block
  its toolbar offers, against the words that edition forbids (the
  manager's `forbiddenWords`), and that the backend's copy of that list
  is the same list.
- `src/editionInstaller.test.ts` reads the installer's template, hooks,
  shell and start-up page for a product name outside the defaults.

Blocks that only one product has (open a file in the desktop tool, view
it as a graph, the lab check panels) are in `src/productBlocks.ts`,
chosen by the same build variable, so the Kilnmark build carries none of
their text.

## What an edition owns

**Its courses.** A course says which edition it belongs to in
`course.json` (`"edition": "kilnmark"`; a course with no key is the
default edition's). The editor lists, opens and publishes only its own
edition's courses (`edition.owns`, `core._course_dir`).

**Where its courses are.** The default edition's are in the manager's
`courses/`, as always. Another edition's are never scaffolded in there:
with nothing set they go in a `courses` folder in the editor's own state
folder. Name the real folder with `PCM_COURSES_DIR` (or
`start-editor.ps1 -CoursesDir`, or the `coursesDir` setting). The
manager's scripts are given the same folder.

**Its state.** An installed editor keeps settings under its own
identifier. From a checkout the default edition keeps `api/settings.json`
as before, and another edition keeps `api/.state-<edition>/`.

**Its manager checkout.** An edition other than the default accepts a
manager folder only when that folder carries the edition's file,
`scripts/editions/<edition>.json` (`core.repo_problem`). A manager
without it has scripts that know nothing of the edition: they would
scaffold from the default templates into that repository's own
`courses/`. Such a folder is refused with the reason, and the first-run
screen never offers it.

**Its manager and exam bank.** `api/tools.py` finds Node and git in the
manager of its own edition (its registry key, in either hive: an
all-users install or one for a single account). The Questions button
looks for its own edition's exam bank only (`api/peb.py`): the folder
its registry key names, in the person's own hive first and then the
machine's, so a bank installed for one account is found as well as one
installed for all. It never opens another edition's bank. When it opens
the bank it sends the course, the manager's folder and the courses
folder this editor is working in (`PCM_COURSES_DIR`), because an
edition whose courses are outside the manager's folder has nothing
under `<manager>/courses` for the bank to read.

**Where it publishes.** `api/edition.py` `publish_url`. Kilnmark has no
course repository yet, so its Publish refuses, sends nothing and says
so. When there is one, it must carry a `.edition` file at its root
naming the edition; Publish refuses a repository of another edition
before anything is copied. A repository with no such file is the default
edition's.

**Its prompts.** The default edition's lab prompt teaches that product's
phrasebook. An edition that forbids words gets the browser prompt
(`core._browser_lab_prompt`): the same page shape, Kilnmark's own words
(nodes, edges, pipelines, flows), British English, the forbidden words
listed as never to be used, and an instruction not to invent a screen
label but to mark the line `<!-- check label -->`.

## The installer

`desktop/src-tauri/tauri.kilnmark.conf.json` is an overlay on the one
shell: name, program file, identifier, art (`icons/kilnmark/`), licence
text (`LICENSE.kilnmark.txt`) and its own NSIS hooks
(`nsis/kilnmark-hooks.nsh`, which defines the wizard's edition words and
then includes the shared `hooks.nsh`). It can install for one account as
well as for all.

```powershell
cd desktop
npm run dist:kilnmark
```

The art is drawn by the manager's `scripts/make-icons.py --brand
kilnmark --badge pencil` and committed, as the default edition's is
(`desktop/README.md`).

## Not done yet

- **Install to the learner app** from Course settings is off in the
  Kilnmark edition: the manager's install script writes to the default
  edition's app.
- **A courses folder picker.** The first-run screen asks for the manager
  folder only. The courses folder is set by variable or setting.
- **The seeded installer** stages every course in the manager's folder,
  which are the default edition's. Do not build a seeded Kilnmark
  installer until it filters by edition.
- **The import prompt** carries the default edition's page rules
  beyond the product's name. The review, rewrite and chat prompts name
  the edition's product, its English and its forbidden words, but the
  review's page rules (the lab's shape) are still the default's.
- **Publish's button** is still shown in the Kilnmark edition. It
  refuses with a plain message; it should be hidden until there is a
  repository.
- **Nothing here has been built or installed as Kilnmark.** The overlay,
  the wizard words and the shell's two changed lines are held by tests
  that read the files; the first build will be the first compile.
- **The web link dialog's examples** are the default edition's.
