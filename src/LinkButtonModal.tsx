// Insert a web link button: pick one of the course's URL launchers, or
// make a new one (name + address), and write `<button data-launch>` at
// the caret. A new or changed launcher is saved into course.json FIRST,
// so the guide never names a key the course doesn't define.

import { useEffect, useState } from "react";

import { api } from "./api";
import { Modal } from "./Modal";
import {
  launcherKeyFor, linkButtonMarkup, linkRowProblem, linkRows, mergeLinkRows,
  type Launchers, type LinkRow,
} from "./linkButtons";

interface LinkButtonModalProps {
  course: string;
  onInsert: (markdown: string) => void;
  onClose: () => void;
}

const NEW = "";

export function LinkButtonModal({ course, onInsert, onClose }: LinkButtonModalProps) {
  const [launchers, setLaunchers] = useState<Launchers | null>(null);
  const [pick, setPick] = useState(NEW);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [action, setAction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getCourse(course)
      .then((c) => setLaunchers((c.launchers as Launchers | undefined) ?? {}))
      .catch((e) => setError((e as Error).message));
  }, [course]);

  const existing = linkRows(launchers ?? {});

  function choose(key: string) {
    setPick(key);
    setError("");
    const row = existing.find((r) => r.key === key);
    setLabel(row?.label ?? "");
    setUrl(row?.url ?? "");
    setAction(row?.action ?? "");
  }

  const key = pick === NEW ? launcherKeyFor(label, Object.keys(launchers ?? {})) : pick;
  const row: LinkRow = { key, label, url, action };
  const before = existing.find((r) => r.key === pick);
  const changed = !before || before.label !== label.trim() || before.url !== url.trim()
    || before.action !== action.trim();

  async function insert() {
    const problem = linkRowProblem(row);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError("");
    try {
      if (changed) {
        const rows = [...existing.filter((r) => r.key !== key), row];
        await api.putCourse(course, { launchers: mergeLinkRows(launchers ?? {}, rows) });
      }
      onInsert(linkButtonMarkup(row));
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Insert web link button"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="author-tool" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="author-save" onClick={insert} disabled={busy || !launchers}>
            {busy ? "Saving…" : changed ? "Save link and insert" : "Insert button"}
          </button>
        </>
      }
    >
      {!launchers && !error ? <p>Loading…</p> : (
        <>
          <label className="author-field">
            <span>Link</span>
            <select className="author-input" value={pick} onChange={(e) => choose(e.target.value)}>
              <option value={NEW}>New link…</option>
              {existing.map((r) => (
                <option key={r.key} value={r.key}>{r.label || r.key} — {r.url}</option>
              ))}
            </select>
            <span className="author-hint">
              Links are kept in the course (course.json <code>launchers</code>), so every guide
              can reuse one, and changing its address here changes every button that opens it.
            </span>
          </label>
          <label className="author-field">
            <span>Name</span>
            <input
              className="author-input" autoFocus placeholder="EMQX Dashboard"
              value={label} onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label className="author-field">
            <span>Address</span>
            <input
              className="author-input" placeholder="http://localhost:18083"
              value={url} onChange={(e) => setUrl(e.target.value)}
            />
            <span className="author-hint">Opens in the learner's default browser.</span>
          </label>
          <label className="author-field">
            <span>Verb (optional)</span>
            <input
              className="author-input" placeholder="Open"
              value={action} onChange={(e) => setAction(e.target.value)}
            />
            <span className="author-hint">Shown before the name, e.g. <em>Log into</em>. Blank means <em>Open</em>.</span>
          </label>
          <p className="author-hint">Writes:</p>
          <pre className="author-hint" style={{ whiteSpace: "pre-wrap" }}>{linkButtonMarkup(row).trim()}</pre>
        </>
      )}
      {error && <p className="author-error">{error}</p>}
    </Modal>
  );
}
