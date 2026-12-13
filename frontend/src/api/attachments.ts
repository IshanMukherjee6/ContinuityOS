import type { Attachment } from "../../../backend/src/types/handover";
import type * as client from "./client";

export const fileTypes = [
  "application/pdf", "text/plain", "text/markdown", "text/csv", "application/json",
  "image/png", "image/jpeg", "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export function fileInput(file: File) {
  if (!file.name.trim() || file.name.length > 200 || /[\\/\r\n]|\.(exe|bat|cmd|sh|ps1|js|msi|dll|scr)$/i.test(file.name))
    throw new Error("Choose a supported file with a valid filename.");
  if (!fileTypes.includes(file.type)) throw new Error("Unsupported file type. Choose a listed format.");
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > 10 * 1024 * 1024)
    throw new Error("Choose a non-empty file up to 10 MiB.");
  return { file_name: file.name, content_type: file.type, size_bytes: file.size };
}

export function committed(file: Attachment) {
  return file.status === "Committed" && !!file.s3_version_id && file.s3_version_id !== "null";
}

function signedUrl(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid transfer address.");
  return url;
}

export function downloadUrl(file: Attachment, raw: string) {
  const url = signedUrl(raw);
  if (!committed(file) || url.searchParams.get("versionId") !== file.s3_version_id)
    throw new Error("Verified download unavailable.");
  return url.href;
}

type UploadApi = Pick<typeof client, "createAttachmentUpload" | "verifyAttachmentUpload">;

export async function uploadAttachment(api: UploadApi, id: string, file: File, signal: AbortSignal,
  uploaded: (pending: Attachment) => void, retry?: Attachment, send = fetch) {
  const input = fileInput(file);
  signal.throwIfAborted();
  let pending = retry;
  if (!pending) {
    const result = await api.createAttachmentUpload(id, input);
    pending = result.attachment;
    if (pending?.status !== "PendingUpload" || pending.handover_id !== id || !pending.attachment_id ||
        pending.content_type !== file.type || pending.size_bytes !== file.size || pending.file_name !== file.name)
      throw new Error("Unexpected upload metadata. Please retry.");
    // Never forward the API bearer or credentials to the object store.
    const response = await send(signedUrl(result.upload_url), {
      method: "PUT", body: file, headers: { "Content-Type": file.type }, signal,
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    }).catch(() => { throw new Error("File transfer interrupted. Retry the upload."); });
    if (!response.ok) throw new Error("Upload failed. Request a new upload by retrying.");
    signal.throwIfAborted();
    uploaded(pending);
  }
  signal.throwIfAborted();
  const { attachment } = await api.verifyAttachmentUpload(id, pending.attachment_id);
  if (!committed(attachment) || attachment.attachment_id !== pending.attachment_id || attachment.handover_id !== id)
    throw new Error("File is awaiting verification. Retry verification.");
  return attachment;
}
