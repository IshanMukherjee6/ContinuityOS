import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3Client = new S3Client({});
const ATTACHMENTS_BUCKET = process.env.ATTACHMENTS_BUCKET || "handover-vault-attachments";
const PRESIGNED_TTL_SECONDS = 300; // 5 minutes

export async function createPresignedUploadUrl(
  key: string,
  contentType: string,
  sizeBytes: number
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: ATTACHMENTS_BUCKET,
    Key: key,
    ContentType: contentType,
    ContentLength: sizeBytes,
  });

  return getSignedUrl(s3Client, command, { expiresIn: PRESIGNED_TTL_SECONDS });
}

export async function createPresignedDownloadUrl(
  key: string,
  fileName: string
): Promise<string> {
  const safeFileName = fileName.replace(/["\r\n]/g, "_");
  const command = new GetObjectCommand({
    Bucket: ATTACHMENTS_BUCKET,
    Key: key,
    ResponseContentDisposition: `attachment; filename="${safeFileName}"`,
  });

  return getSignedUrl(s3Client, command, { expiresIn: PRESIGNED_TTL_SECONDS });
}
