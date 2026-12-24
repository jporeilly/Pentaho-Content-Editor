// Lab Files manager — upload .ktr/.kjb/data into a lab's files/ folder and
// insert the matching "Open in PDI" / "View graph" button for a file.

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { edition } from "./edition";
import { Modal } from "./Modal";
import { productBlocks } from "./productBlocks";

interface LabFilesModalProps {
  course: string;
  lab: string;
  onClose: () => void;
  /** Insert markdown at the editor caret (e.g. a launch/graph button). */
  onInsert: (text: string) => void;
}

export function LabFilesModal({ course, lab, onClose, onInsert }: LabFilesModalProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const load = () => api.listLabFiles(course, lab).then(setFiles).catch(() => setFiles([]));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [course, lab]);

  async function upload(f: File) {
    setBusy(true);
    setError("");
    try {
      await api.uploadLabFile(course, lab, f);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // The hint is the edition's; text between backticks is set as code.
  const hint = edition.labFilesHint.split("`").map((part, i) =>
    i % 2 ? <code key={i}>{part}</code> : part);

  return (
    <Modal
      title={`Lab files — ${lab}`}
      onClose={onClose}
      busy={busy}
      footer={<button type="button" className="author-tool" onClick={onClose}>Close</button>}
    >
      <p className="author-hint">
        Files here live in the lab's <code>files/</code> folder. {hint}
      </p>
      <div>
        <button type="button" className="author-tool" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? "Uploading…" : "Upload file"}
        </button>
        <input
          ref={inputRef}
          type="file"
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }}
        />
      </div>
      {files.length === 0 ? (
        <p className="author-hint">No files yet.</p>
      ) : (
        files.map((f) => (
          <div key={f} className="author-outline-lab">
            <span className="author-input" style={{ flex: "1 1 auto", background: "transparent", border: "none" }}>{f}</span>
            {productBlocks.takesInserts(f) && productBlocks.fileInserts.map((b) => (
              <button key={b.label} type="button" className="author-mini-btn" title={b.title}
                onClick={() => onInsert(b.build(f))}>
                {b.label}
              </button>
            ))}
            <button type="button" className="author-mini-btn" title="Insert download link"
              onClick={() => onInsert(`[${f}](files/${f})\n\n`)}>
              + Link
            </button>
          </div>
        ))
      )}
      {error && <p className="author-error">{error}</p>}
    </Modal>
  );
}
