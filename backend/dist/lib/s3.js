"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPresignedUploadUrl = createPresignedUploadUrl;
exports.createPresignedDownloadUrl = createPresignedDownloadUrl;
exports.headAttachmentObject = headAttachmentObject;
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const s3Client = new client_s3_1.S3Client({});
const ATTACHMENTS_BUCKET = process.env.ATTACHMENTS_BUCKET || "handover-vault-attachments";
const PRESIGNED_TTL_SECONDS = 300; // 5 minutes
async function createPresignedUploadUrl(key, contentType, sizeBytes) {
    const command = new client_s3_1.PutObjectCommand({
        Bucket: ATTACHMENTS_BUCKET,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
    });
    return (0, s3_request_presigner_1.getSignedUrl)(s3Client, command, { expiresIn: PRESIGNED_TTL_SECONDS });
}
async function createPresignedDownloadUrl(key, fileName) {
    const safeFileName = fileName.replace(/["\r\n]/g, "_");
    const command = new client_s3_1.GetObjectCommand({
        Bucket: ATTACHMENTS_BUCKET,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${safeFileName}"`,
    });
    return (0, s3_request_presigner_1.getSignedUrl)(s3Client, command, { expiresIn: PRESIGNED_TTL_SECONDS });
}
async function headAttachmentObject(key) {
    try {
        const response = await s3Client.send(new client_s3_1.HeadObjectCommand({
            Bucket: ATTACHMENTS_BUCKET,
            Key: key,
        }));
        return {
            contentLength: response.ContentLength,
            contentType: response.ContentType,
        };
    }
    catch (err) {
        const name = err?.name;
        const statusCode = err?.$metadata?.httpStatusCode;
        if (name === "NotFound" || name === "NoSuchKey" || statusCode === 404) {
            return null;
        }
        throw err;
    }
}
//# sourceMappingURL=s3.js.map