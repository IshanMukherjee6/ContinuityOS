import { queryAll } from "./query";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import type { ActivityEvent, Attachment, Handover, HandoverStatus } from "../types/handover";
import { HttpError } from "./auth";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });

const HANDOVERS_TABLE = process.env.HANDOVERS_TABLE;
const ATTACHMENTS_TABLE = process.env.ATTACHMENTS_TABLE;
const ACTIVITY_TABLE = process.env.ACTIVITY_TABLE;

export async function putHandover(handover: Handover): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: HANDOVERS_TABLE,
      Item: handover,
    })
  );
}

export async function getHandoverById(handoverId: string, organisationId: string): Promise<Handover | null> {
  const result = await docClient.send(
    new GetCommand({
      TableName: HANDOVERS_TABLE,
      Key: { handover_id: handoverId },
      ConsistentRead: true,
    })
  );
  return result.Item?.organisation_id === organisationId ? result.Item as Handover : null;
}

export async function listHandoversBySender(
  senderUserId: string,
  status?: HandoverStatus
): Promise<Handover[]> {
  return queryAll<Handover>(docClient, {
    TableName: HANDOVERS_TABLE,
    IndexName: "SenderIndex",
    KeyConditionExpression: "sender_user_id = :sender",
    ExpressionAttributeValues: {
      ":sender": senderUserId,
      ...(status ? { ":status": status } : {}),
    },
    ...(status ? { FilterExpression: "#st = :status", ExpressionAttributeNames: { "#st": "status" } } : {}),
  });
}

export async function listHandoversByRecipient(
  recipientUserId: string,
  status?: HandoverStatus
): Promise<Handover[]> {
  // MVP query: filter authorized non-Draft handovers containing recipientUserId
  return queryAll<Handover>(docClient, {
    TableName: HANDOVERS_TABLE,
    IndexName: "StatusIndex",
    KeyConditionExpression: "#st = :status",
    FilterExpression: "contains(recipient_user_ids, :recipient)",
    ExpressionAttributeNames: { "#st": "status" },
    ExpressionAttributeValues: {
      ":status": status ?? "Shared",
      ":recipient": recipientUserId,
    },
  });
}

export async function updateHandoverRecord(
  handoverId: string,
  updates: Partial<Handover>,
  expectedStatus: HandoverStatus,
  expectedUpdatedAt: string
): Promise<Handover> {
  const updateEntries = Object.entries(updates).filter(
    ([key, val]) => key !== "handover_id" && val !== undefined
  );

  const exprNames: Record<string, string> = { "#updated_at": "updated_at", "#status": "status" };
  const exprValues: Record<string, unknown> = { ":expected_updated_at": expectedUpdatedAt, ":status": expectedStatus };
  const setParts: string[] = [];

  updateEntries.forEach(([key, value], idx) => {
    const nameKey = `#f${idx}`;
    const valKey = `:v${idx}`;
    exprNames[nameKey] = key;
    exprValues[valKey] = value;
    setParts.push(`${nameKey} = ${valKey}`);
  });

  try {
    const result = await docClient.send(
      new UpdateCommand({
        TableName: HANDOVERS_TABLE,
        Key: { handover_id: handoverId },
        UpdateExpression: `SET ${setParts.join(", ")}`,
        ConditionExpression: "attribute_exists(handover_id) AND #status = :status AND #updated_at = :expected_updated_at",
        ExpressionAttributeNames: exprNames,
        ExpressionAttributeValues: exprValues,
        ReturnValues: "ALL_NEW",
      })
    );
    return result.Attributes as Handover;
  } catch (err: unknown) {
    if ((err as { name?: string })?.name === "ConditionalCheckFailedException") {
      throw new HttpError(
        409,
        "CONFLICT",
        "Handover was modified concurrently. Refresh and retry."
      );
    }
    throw err;
  }
}

export async function putAttachmentRecord(attachment: Attachment): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: ATTACHMENTS_TABLE,
      Item: attachment,
    })
  );
}

export async function getAttachmentById(
  handoverId: string,
  attachmentId: string
): Promise<Attachment | null> {
  const result = await docClient.send(
    new GetCommand({
      TableName: ATTACHMENTS_TABLE,
      Key: { handover_id: handoverId, attachment_id: attachmentId },
      ConsistentRead: true,
    })
  );
  return (result.Item as Attachment | undefined) ?? null;
}

export async function listAttachmentsByHandover(handoverId: string): Promise<Attachment[]> {
  return queryAll<Attachment>(docClient, {
    TableName: ATTACHMENTS_TABLE,
    KeyConditionExpression: "handover_id = :hid",
    ExpressionAttributeValues: { ":hid": handoverId },
  });
}

export async function putActivityEvent(event: ActivityEvent): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: ACTIVITY_TABLE,
      Item: event,
    })
  );
}

export async function listActivityByHandover(handoverId: string): Promise<ActivityEvent[]> {
  return queryAll<ActivityEvent>(docClient, {
    TableName: ACTIVITY_TABLE,
    KeyConditionExpression: "handover_id = :hid",
    ExpressionAttributeValues: { ":hid": handoverId },
    ScanIndexForward: true,
  });
}

// Pin downloads to the version inspected by HeadObject. Only one verifier may emit activity.
export async function commitAttachment(attachment: Attachment, activity: ActivityEvent, org: string) {
  const { handover_id, attachment_id } = attachment;
  try {
    await docClient.send(new TransactWriteCommand({
      TransactItems: [
        { ConditionCheck: {
          TableName: HANDOVERS_TABLE, Key: { handover_id },
          ConditionExpression: "#st = :draft AND sender_user_id = :owner AND organisation_id = :org",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: { ":draft": "Draft", ":owner": activity.actor_user_id, ":org": org },
        } },
        { Update: {
          TableName: ATTACHMENTS_TABLE, Key: { handover_id, attachment_id },
          UpdateExpression: "SET #st = :done, s3_version_id = :version",
          ConditionExpression: "#st = :pending AND s3_object_key = :key",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: {
            ":pending": "PendingUpload", ":done": "Committed",
            ":version": attachment.s3_version_id, ":key": attachment.s3_object_key,
          },
        } },
        { Put: {
          TableName: ACTIVITY_TABLE, Item: activity,
          ConditionExpression: "attribute_not_exists(event_timestamp)",
        } },
      ],
    }));
    return attachment;
  } catch (error) {
    if ((error as Error).name !== "TransactionCanceledException") throw error;
    const current = await getAttachmentById(handover_id, attachment_id);
    if (current?.status === "Committed" && current.s3_version_id) return current;
    throw new HttpError(409, "CONFLICT", "Refresh the draft before retrying verification.");
  }
}
