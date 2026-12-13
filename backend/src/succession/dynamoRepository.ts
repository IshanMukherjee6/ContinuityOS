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
  filterHandoversForOrganisation,
  matchProductionCognitoMember,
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

function createDocClient(region?: string): DynamoDBDocumentClient {
  const client = new DynamoDBClient(region ? { region } : {});
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

function getRequiredTableNames() {
  const successionTable = process.env.SUCCESSION_TABLE?.trim();
  const handoversTable = process.env.HANDOVERS_TABLE?.trim();
  if (!successionTable || !handoversTable) {
    throw new HttpError(
      500,
      "CONFIGURATION_ERROR",
      "SUCCESSION_TABLE and HANDOVERS_TABLE environment variables must be configured."
    );
  }
  return { successionTable, handoversTable };
}

type SuccessionItem = Record<string, unknown> & {
  PK: string;
  SK: string;
  entity_type?: string;
};

/**
 * Production DynamoDB data source.
 * Reads live DynamoDB tables strictly and NEVER silently substitutes fictional fixtures.
 */
export class DynamoSuccessionDataSource implements SuccessionDataSource {
  private readonly docClient = createDocClient();

  async authorizeMember(user: AuthenticatedUser): Promise<SuccessionMember> {
    const { successionTable } = getRequiredTableNames();
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(successionTable, pk, "MEMBER#");
    const members = items.map((i) => i as unknown as SuccessionMember);

    if (members.length === 0) {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Organisation succession members are not seeded or caller is not authorised."
      );
    }

    return matchProductionCognitoMember(members, user);
  }

  async loadSnapshot(departmentId?: string): Promise<SuccessionSnapshot> {
    const { successionTable, handoversTable } = getRequiredTableNames();
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(successionTable, pk);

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

    // Project only metadata fields required for Knowledge Debt & Simulator;
    // never read private handover body fields (context, blockers, decisions).
    const handoversRes = await this.docClient.send(
      new ScanCommand({
        TableName: handoversTable,
        ProjectionExpression:
          "handover_id, #st, sender_user_id, recipient_user_ids, acknowledged_at, requirement_ids",
        ExpressionAttributeNames: { "#st": "status" },
      })
    );
    const allHandovers = (handoversRes.Items ??
      []) as HandoverWithRequirements[];
    const handovers = filterHandoversForOrganisation(allHandovers, members);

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
    tableName: string,
    pk: string,
    skPrefix?: string
  ): Promise<SuccessionItem[]> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: tableName,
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
  region: string;
  successionTable: string;
  handoversTable: string;
  successionCreated: number;
  successionSkipped: number;
  cognitoMappingsUpdated: number;
  handoversCreated: number;
  handoversSkipped: number;
}

/**
 * Idempotent deployment seeder for stack-generated Succession and Handovers tables.
 * Requires explicit table names and AWS region; never falls back to hardcoded defaults.
 */
export async function seedSuccessionData(options: {
  region: string;
  successionTable: string;
  handoversTable: string;
  cognitoSubs?: CognitoSubMapping;
  includeSampleHandovers?: boolean;
}): Promise<SeedResult> {
  const { region, successionTable, handoversTable } = options;
  if (!region.trim() || !successionTable.trim() || !handoversTable.trim()) {
    throw new Error(
      "region, successionTable, and handoversTable are all required."
    );
  }

  const docClient = createDocClient(region);
  const cognitoSubs = options.cognitoSubs ?? {};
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

  if (options.includeSampleHandovers) {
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
    region,
    successionTable,
    handoversTable,
    successionCreated,
    successionSkipped,
    cognitoMappingsUpdated,
    handoversCreated,
    handoversSkipped,
  };
}
