import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { HttpError, type AuthenticatedUser } from "../lib/auth";
import {
  ORGANISATION_ID,
  ORGANISATION_NAME,
  SEED_HANDOVERS,
} from "./fixtures";
import {
  buildSeedDynamoItems,
  matchAuthorisedMember,
  type CognitoSubMapping,
  type SuccessionDataSource,
  type SuccessionSnapshot,
} from "./repository";
import type {
  Department,
  HandoverWithRequirements,
  KnowledgeRequirement,
  OperationalProcess,
  SuccessionMember,
} from "./types";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

const SUCCESSION_TABLE =
  process.env.SUCCESSION_TABLE || "HandoverVault-Succession";
const HANDOVERS_TABLE =
  process.env.HANDOVERS_TABLE || "HandoverVault-Handovers";

type SuccessionItem = Record<string, unknown> & {
  PK: string;
  SK: string;
  entity_type?: string;
};

/**
 * Production DynamoDB data source.
 * Reads live DynamoDB tables strictly and NEVER silently substitutes fictional fixtures.
 * Enforces explicit Cognito `sub` -> SuccessionMember organisation membership.
 */
export class DynamoSuccessionDataSource implements SuccessionDataSource {
  async authorizeMember(user: AuthenticatedUser): Promise<SuccessionMember> {
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(pk, "MEMBER#");
    const members = items.map((i) => i as unknown as SuccessionMember);

    if (members.length === 0) {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Organisation succession members are not seeded or caller is not authorised."
      );
    }

    const bySub = members.find(
      (m) =>
        m.organisation_id === ORGANISATION_ID &&
        typeof m.cognito_sub === "string" &&
        m.cognito_sub.length > 0 &&
        m.cognito_sub === user.userId
    );
    if (bySub) return bySub;

    if (user.email) {
      const emailLower = user.email.trim().toLowerCase();
      const byEmail = members.find(
        (m) =>
          m.organisation_id === ORGANISATION_ID &&
          !m.cognito_sub &&
          m.email.toLowerCase() === emailLower
      );
      if (byEmail) return byEmail;
    }

    return matchAuthorisedMember(members, {
      ...user,
      userId: `cognito:${user.userId}`,
    });
  }

  async loadSnapshot(departmentId?: string): Promise<SuccessionSnapshot> {
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(pk);

    const departments = items
      .filter((i) => i.SK.startsWith("DEPT#"))
      .map((i) => i as unknown as Department);
    const members = items
      .filter((i) => i.SK.startsWith("MEMBER#"))
      .map((i) => i as unknown as SuccessionMember);
    const requirementsAll = items
      .filter((i) => i.SK.startsWith("REQ#"))
      .map((i) => i as unknown as KnowledgeRequirement);
    const processesAll = items
      .filter((i) => i.SK.startsWith("PROC#"))
      .map((i) => i as unknown as OperationalProcess);

    const handoversRes = await docClient.send(
      new ScanCommand({
        TableName: HANDOVERS_TABLE,
      })
    );
    const handovers = (handoversRes.Items ?? []) as HandoverWithRequirements[];

    return {
      organisationId: ORGANISATION_ID,
      organisationName: ORGANISATION_NAME,
      departments,
      members,
      requirements: departmentId
        ? requirementsAll.filter((r) => r.department_id === departmentId)
        : requirementsAll,
      processes: departmentId
        ? processesAll.filter((p) => p.department_id === departmentId)
        : processesAll,
      handovers,
    };
  }

  private async queryOrgItems(
    pk: string,
    skPrefix?: string
  ): Promise<SuccessionItem[]> {
    const res = await docClient.send(
      new QueryCommand({
        TableName: SUCCESSION_TABLE,
        KeyConditionExpression: skPrefix
          ? "PK = :pk AND begins_with(SK, :prefix)"
          : "PK = :pk",
        ExpressionAttributeValues: skPrefix
          ? { ":pk": pk, ":prefix": skPrefix }
          : { ":pk": pk },
      })
    );
    return (res.Items ?? []) as SuccessionItem[];
  }
}

export interface SeedResult {
  successionCreated: number;
  successionSkipped: number;
  cognitoMappingsUpdated: number;
  handoversCreated: number;
  handoversSkipped: number;
}

/**
 * Idempotent deployment seeder for `HandoverVault-Succession` (and optionally demo handovers).
 * Safe to execute repeatedly: uses conditional `attribute_not_exists` writes.
 */
export async function seedSuccessionData(options?: {
  cognitoSubs?: CognitoSubMapping;
  includeSampleHandovers?: boolean;
  successionTable?: string;
  handoversTable?: string;
}): Promise<SeedResult> {
  const successionTable = options?.successionTable ?? SUCCESSION_TABLE;
  const handoversTable = options?.handoversTable ?? HANDOVERS_TABLE;
  const cognitoSubs = options?.cognitoSubs ?? {};
  const seedItems = buildSeedDynamoItems(ORGANISATION_ID, cognitoSubs);

  let successionCreated = 0;
  let successionSkipped = 0;
  let cognitoMappingsUpdated = 0;
  let handoversCreated = 0;
  let handoversSkipped = 0;

  for (const item of seedItems) {
    try {
      await docClient.send(
        new PutCommand({
          TableName: successionTable,
          Item: item,
          ConditionExpression:
            "attribute_not_exists(PK) AND attribute_not_exists(SK)",
        })
      );
      successionCreated += 1;
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === "ConditionalCheckFailedException") {
        successionSkipped += 1;
      } else {
        throw err;
      }
    }
  }

  for (const [memberId, sub] of Object.entries(cognitoSubs)) {
    if (!sub) continue;
    await docClient.send(
      new UpdateCommand({
        TableName: successionTable,
        Key: { PK: `ORG#${ORGANISATION_ID}`, SK: `MEMBER#${memberId}` },
        UpdateExpression: "SET cognito_sub = :sub",
        ExpressionAttributeValues: { ":sub": sub },
      })
    );
    cognitoMappingsUpdated += 1;
  }

  if (options?.includeSampleHandovers) {
    for (const handover of SEED_HANDOVERS) {
      const remappedSender =
        cognitoSubs[handover.sender_user_id] ?? handover.sender_user_id;
      const remappedRecipients = handover.recipient_user_ids.map(
        (id) => cognitoSubs[id] ?? id
      );
      const remappedAckBy = handover.acknowledged_by
        ? cognitoSubs[handover.acknowledged_by] ?? handover.acknowledged_by
        : handover.acknowledged_by;

      try {
        await docClient.send(
          new PutCommand({
            TableName: handoversTable,
            Item: {
              ...handover,
              sender_user_id: remappedSender,
              recipient_user_ids: remappedRecipients,
              acknowledged_by: remappedAckBy,
            },
            ConditionExpression: "attribute_not_exists(handover_id)",
          })
        );
        handoversCreated += 1;
      } catch (err: unknown) {
        if (
          (err as { name?: string })?.name === "ConditionalCheckFailedException"
        ) {
          handoversSkipped += 1;
        } else {
          throw err;
        }
      }
    }
  }

  return {
    successionCreated,
    successionSkipped,
    cognitoMappingsUpdated,
    handoversCreated,
    handoversSkipped,
  };
}
