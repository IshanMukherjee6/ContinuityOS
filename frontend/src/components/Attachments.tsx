import { useEffect, useRef, useState } from "react";
import type { Attachment } from "../../../backend/src/types/handover";
import { cognito } from "../auth/cognito";
import * as client from "../api/client";
import { committed, downloadUrl, fileInput, fileTypes, uploadAttachment } from "../api/attachments";

interface Props {
  id: string;
  files: Attachment[];
  editable: boolean;
  onVerified: () => void;
}

export function Attachments({ id, files, editable, onVerified }: Props) {
  const [file, setFile] = useState<File>();
  const [pending, setPending] = useState<Attachment>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const lifetime = new AbortController();
    controller.current = lifetime;
    return () => lifetime.abort();
  }, []);
  const visible = files.filter(committed);

  async function upload() {
    if (!file || busy) return;
    setError("");
    setBusy(pending ? "Verifying..." : "Uploading...");
    try {
      await uploadAttachment(client, id, file, AbortSignal.any([controller.current!.signal, cognito.getSignal()]), item => {
        setPending(item);
        setBusy("Verifying...");
      }, pending);
      onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify this upload.");
    } finally {
      setBusy("");
    }
  }

  async function download(item: Attachment) {
    setBusy("Preparing download...");
    setError("");
    try {
      const result = await client.getAttachmentDownload(id, item.attachment_id);
      if (controller.current!.signal.aborted || result.attachment.attachment_id !== item.attachment_id ||
          result.attachment.handover_id !== id || result.attachment.s3_version_id !== item.s3_version_id) {
        throw new Error("File changed. Reload this handover.");
      }
      const link = document.createElement("a");
      link.href = downloadUrl(item, result.download_url);
      link.referrerPolicy = "no-referrer";
      link.click();
    } catch {
      setError("Download unavailable. Refresh the handover and retry.");
    } finally {
      setBusy("");
    }
  }

  return <section className="files">
    <h2>Attachments ({visible.length})</h2>
    {visible.map(item => <button type="button" className="quiet" key={item.attachment_id}
      disabled={!!busy} onClick={() => download(item)}>Download {item.file_name}</button>)}
    {editable && <>
      <label>Attach a file
        <input type="file" accept={fileTypes.join(",")} disabled={!!busy} onChange={e => {
          const selected = e.target.files?.[0];
          setPending(undefined);
          setFile(undefined);
          setError("");
          if (!selected) return;
          try { fileInput(selected); setFile(selected); }
          catch (err) { setError((err as Error).message); }
        }} />
      </label>
      <small>PDF, TXT, Markdown, CSV, JSON, PNG, JPEG, WebP, DOCX or XLSX. Maximum 10 MiB.</small>
      <button className="secondary" disabled={!file || !!busy} onClick={upload}>
        {pending ? "Retry verification" : "Upload and verify"}
      </button>
    </>}
    {busy && <p role="status">{busy}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
