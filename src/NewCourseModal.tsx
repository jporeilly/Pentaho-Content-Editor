// New-course modal. Replaces the old window.prompt/confirm flow, which
// was fragile (native dialogs, invisible errors) — the "click OK, nothing
// happens" report. All courses are hands-on workshops built from scratch,
// so there's no academy option: just a title, and errors show inline.

import { useState } from "react";
import { api } from "./api";
import { Modal } from "./Modal";
import { edition } from "./edition";

interface NewCourseModalProps {
  onClose: () => void;
  onCreated: (courseId: string) => void;
}

export function NewCourseModal({ onClose, onCreated }: NewCourseModalProps) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    const t = title.trim();
    if (!t) { setError("Give the course a title."); return; }
    setBusy(true);
    setError("");
    try {
      const created = await api.createCourse(t, "workshop");
      onCreated(created.id);
      onClose();
    } catch (e) {
      setError((e as Error).message || "Couldn’t create the course.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New course"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className="author-tool" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="author-save" onClick={create} disabled={busy || !title.trim()}>
            {busy ? "Creating…" : "Create course"}
          </button>
        </>
      }
    >
      <label className="author-field">
        <span>Course title</span>
        <input
          className="author-input"
          value={title}
          autoFocus
          placeholder={edition.placeholders.courseTitle}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") create(); }}
        />
      </label>
      <p className="author-hint">
        Creates a hands-on workshop with a starter “Getting Started” lab
        you can edit right away.
      </p>
      {error && <p className="author-error">{error}</p>}
    </Modal>
  );
}
