"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.putHandover = putHandover;
exports.getHandoverById = getHandoverById;
exports.listHandoversBySender = listHandoversBySender;
exports.listHandoversByRecipient = listHandoversByRecipient;
exports.updateHandoverRecord = updateHandoverRecord;
exports.putAttachmentRecord = putAttachmentRecord;
exports.getAttachmentById = getAttachmentById;
exports.listAttachmentsByHandover = listAttachmentsByHandover;
exports.putActivityEvent = putActivityEvent;
exports.listActivityByHandover = listActivityByHandover;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const auth_1 = require("./auth");
const client = new client_dynamodb_1.DynamoDBClient({});
const docClient = lib_dynamodb_1.DynamoDBDocumentClient.from(client);
const HANDOVERS_TABLE = process.env.HANDOVERS_TABLE || "HandoverVault-Handovers";
const ATTACHMENTS_TABLE = process.env.ATTACHMENTS_TABLE || "HandoverVault-Attachments";
const ACTIVITY_TABLE = process.env.ACTIVITY_TABLE || "HandoverVault-Activity";
async function putHandover(handover) {
    await docClient.send(new lib_dynamodb_1.PutCommand({
        TableName: HANDOVERS_TABLE,
        Item: handover,
    }));
}
async function getHandoverById(handoverId) {
    const result = await docClient.send(new lib_dynamodb_1.GetCommand({
        TableName: HANDOVERS_TABLE,
        Key: { handover_id: handoverId },
    }));
    return result.Item ?? null;
}
async function listHandoversBySender(senderUserId, status) {
    const result = await docClient.send(new lib_dynamodb_1.QueryCommand({
        TableName: HANDOVERS_TABLE,
        IndexName: "SenderIndex",
        KeyConditionExpression: "sender_user_id = :sender",
        ExpressionAttributeValues: {
            ":sender": senderUserId,
            ...(status ? { ":status": status } : {}),
        },
        ...(status ? { FilterExpression: "#st = :status", ExpressionAttributeNames: { "#st": "status" } } : {}),
    }));
    return result.Items ?? [];
}
async function listHandoversByRecipient(recipientUserId, status) {
    // MVP query: filter authorized non-Draft handovers containing recipientUserId
    const result = await docClient.send(new lib_dynamodb_1.QueryCommand({
        TableName: HANDOVERS_TABLE,
        IndexName: "StatusIndex",
        KeyConditionExpression: "#st = :status",
        FilterExpression: "contains(recipient_user_ids, :recipient)",
        ExpressionAttributeNames: { "#st": "status" },
        ExpressionAttributeValues: {
            ":status": status ?? "Shared",
            ":recipient": recipientUserId,
        },
    }));
    return result.Items ?? [];
}
async function updateHandoverRecord(handoverId, updates, expectedUpdatedAt) {
    const updateEntries = Object.entries(updates).filter(([key, val]) => key !== "handover_id" && val !== undefined);
    if (updateEntries.length === 0) {
        const existing = await getHandoverById(handoverId);
        if (!existing) {
            throw new auth_1.HttpError(404, "NOT_FOUND", "Handover not found.");
        }
        return existing;
    }
    const exprNames = { "#updated_at": "updated_at" };
    const exprValues = { ":expected_updated_at": expectedUpdatedAt };
    const setParts = [];
    updateEntries.forEach(([key, value], idx) => {
        const nameKey = `#f${idx}`;
        const valKey = `:v${idx}`;
        exprNames[nameKey] = key;
        exprValues[valKey] = value;
        setParts.push(`${nameKey} = ${valKey}`);
    });
    try {
        const result = await docClient.send(new lib_dynamodb_1.UpdateCommand({
            TableName: HANDOVERS_TABLE,
            Key: { handover_id: handoverId },
            UpdateExpression: `SET ${setParts.join(", ")}`,
            ConditionExpression: "attribute_exists(handover_id) AND #updated_at = :expected_updated_at",
            ExpressionAttributeNames: exprNames,
            ExpressionAttributeValues: exprValues,
            ReturnValues: "ALL_NEW",
        }));
        return result.Attributes;
    }
    catch (err) {
        if (err?.name === "ConditionalCheckFailedException") {
            throw new auth_1.HttpError(409, "CONFLICT", "Handover was modified concurrently. Refresh and retry.");
        }
        throw err;
    }
}
async function putAttachmentRecord(attachment) {
    await docClient.send(new lib_dynamodb_1.PutCommand({
        TableName: ATTACHMENTS_TABLE,
        Item: attachment,
    }));
}
async function getAttachmentById(handoverId, attachmentId) {
    const result = await docClient.send(new lib_dynamodb_1.GetCommand({
        TableName: ATTACHMENTS_TABLE,
        Key: { handover_id: handoverId, attachment_id: attachmentId },
    }));
    return result.Item ?? null;
}
async function listAttachmentsByHandover(handoverId) {
    const result = await docClient.send(new lib_dynamodb_1.QueryCommand({
        TableName: ATTACHMENTS_TABLE,
        KeyConditionExpression: "handover_id = :hid",
        ExpressionAttributeValues: { ":hid": handoverId },
    }));
    return result.Items ?? [];
}
async function putActivityEvent(event) {
    await docClient.send(new lib_dynamodb_1.PutCommand({
        TableName: ACTIVITY_TABLE,
        Item: event,
    }));
}
async function listActivityByHandover(handoverId) {
    const result = await docClient.send(new lib_dynamodb_1.QueryCommand({
        TableName: ACTIVITY_TABLE,
        KeyConditionExpression: "handover_id = :hid",
        ExpressionAttributeValues: { ":hid": handoverId },
        ScanIndexForward: true,
    }));
    return result.Items ?? [];
}
//# sourceMappingURL=dynamo.js.map