import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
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

export interface HeadObjectMetadata {
  contentLength?: number;
  contentType?: string;
}

export async function headAttachmentObject(key: string): Promise<HeadObjectMetadata | null> {
  try {
    const response = await s3Client.send(
      new HeadObjectCommand({
        Bucket: ATTACHMENTS_BUCKET,
        Key: key,
      })
    );
    return {
      contentLength: response.ContentLength,
      contentType: response.ContentType,
    };
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name;
    const statusCode = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (name === "NotFound" || name === "NoSuchKey" || statusCode === 404) {
      return null;
    }
    throw err;
  }
}
