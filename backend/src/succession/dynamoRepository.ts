import { queryAll } from "../lib/query";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { HttpError, type AuthenticatedUser } from "../lib/auth";
import {
  ORGANISATION_ID,
  ORGANISATION_NAME,
  SEED_HANDOVERS,
  SEED_MEMBERS,
  SEED_REQUIREMENTS,
} from "./fixtures";
import {
  buildSeedDynamoItems,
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

function domainFields({ PK, SK, entity_type, ...data }: SuccessionItem) {
  return data;
}

/**
 * Production DynamoDB data source.
 * Reads live DynamoDB tables strictly and NEVER silently substitutes fictional fixtures.
 */
export class DynamoSuccessionDataSource implements SuccessionDataSource {
  private readonly docClient = createDocClient();

  async authorizeMember(user: AuthenticatedUser): Promise<SuccessionMember> {
    return matchProductionCognitoMember(await this.listMembers(), user);
  }

  async listMembers(): Promise<SuccessionMember[]> {
    const { successionTable } = getRequiredTableNames();
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(successionTable, pk, "MEMBER#");
    const members = items.map((i) => domainFields(i) as unknown as SuccessionMember);

    if (members.length === 0) {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Organisation succession members are not seeded or caller is not authorised."
      );
    }

    return members.filter(m => m.organisation_id === ORGANISATION_ID);
  }

  async validateRequirements(ids?: string[]) {
    if (!ids?.length) return;
    const items = await this.queryOrgItems(getRequiredTableNames().successionTable, "ORG#" + ORGANISATION_ID, "REQ#");
    const valid = new Set(items.map(item => item.requirement_id));
    if (ids.some(id => !valid.has(id))) {
      throw new HttpError(400, "INVALID_REQUIREMENT", "Unknown organisation requirement.");
    }
  }

  async loadSnapshot(departmentId?: string, includeHandovers = true): Promise<SuccessionSnapshot> {
    const { successionTable, handoversTable } = getRequiredTableNames();
    const pk = `ORG#${ORGANISATION_ID}`;
    const items = await this.queryOrgItems(successionTable, pk);

    const departments = items
      .filter((i) => i.SK.startsWith("DEPT#"))
      .map((i) => domainFields(i) as unknown as Department);
    const members = items
      .filter((i) => i.SK.startsWith("MEMBER#"))
      .map((i) => domainFields(i) as unknown as SuccessionMember)
      .filter(m => m.organisation_id === ORGANISATION_ID);
    const requirementsAll = items
      .filter((i) => i.SK.startsWith("REQ#"))
      .map((i) => domainFields(i) as unknown as KnowledgeRequirement);
    const processesAll = items
      .filter((i) => i.SK.startsWith("PROC#"))
      .map((i) => domainFields(i) as unknown as OperationalProcess);

    const rows = includeHandovers ? await queryAll<HandoverWithRequirements>(this.docClient, {
      TableName: handoversTable,
      IndexName: "OrganisationIndex",
      KeyConditionExpression: "organisation_id = :org",
      ExpressionAttributeValues: { ":org": ORGANISATION_ID },
      ProjectionExpression: "organisation_id, handover_id, #st, acknowledged_at, requirement_ids",
      ExpressionAttributeNames: { "#st": "status" },
    }) : [];
    const handovers = rows.filter(row => row.organisation_id === ORGANISATION_ID);

    // Honour explicit PATCH replacements and clears ahead of legacy seed pointers.
    const links = new Map(handovers.map(h => [h.handover_id, h.requirement_ids]));
    for (const req of requirementsAll) {
      if (req.handover_id && links.get(req.handover_id)?.includes(req.requirement_id) === false) {
        req.handover_id = null;
      }
    }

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
    const items = await queryAll<SuccessionItem>(this.docClient, {
      TableName: tableName,
      ConsistentRead: true,
      KeyConditionExpression: skPrefix ? "PK = :pk AND begins_with(SK, :prefix)" : "PK = :pk",
      ExpressionAttributeValues: skPrefix ? { ":pk": pk, ":prefix": skPrefix } : { ":pk": pk },
    });
    return items;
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
  const subs = SEED_MEMBERS.map(m => cognitoSubs[m.member_id]);
  if (!/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/.test(region) ||
      ![successionTable, handoversTable].every(t => /^[A-Za-z0-9_.-]{3,255}$/.test(t)) ||
      successionTable === handoversTable ||
      subs.some(s => !s || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)) ||
      new Set(subs.map(s => s?.toLowerCase())).size !== subs.length) {
    throw new Error("Expected distinct stack tables, region and three unique Cognito subjects.");
  }

  const seedItems = buildSeedDynamoItems(ORGANISATION_ID, cognitoSubs);
  const members = seedItems.filter(item => item.entity_type === "member");
  // Bind all demo identities together. A conflicting existing binding cancels the transaction.
  await docClient.send(new TransactWriteCommand({
    TransactItems: members.map(item => {
      const fields = Object.entries(item).filter(([key]) => !["PK", "SK", "cognito_sub"].includes(key));
      return { Update: {
        TableName: successionTable,
        Key: { PK: item.PK, SK: item.SK },
        ConditionExpression: "attribute_not_exists(cognito_sub) OR attribute_type(cognito_sub, :null) OR cognito_sub = :sub",
        UpdateExpression: "SET cognito_sub = :sub, " + fields.map(([key]) =>
          "#" + key + " = if_not_exists(#" + key + ", :" + key + ")").join(", "),
        ExpressionAttributeNames: Object.fromEntries(fields.map(([key]) => ["#" + key, key])),
        ExpressionAttributeValues: {
          ":sub": cognitoSubs[item.SK.slice("MEMBER#".length)], ":null": "NULL",
          ...Object.fromEntries(fields.map(([key, value]) => [":" + key, value])),
        },
      } };
    }),
  }));
  let successionCreated = 0;
  let successionSkipped = 0;
  const cognitoMappingsUpdated = members.length;
  let handoversCreated = 0;
  let handoversSkipped = 0;

  for (const item of seedItems) {
    if (item.entity_type === "member") continue;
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

  if (options.includeSampleHandovers) {
    for (const handover of SEED_HANDOVERS) {
      const remap = (id: string) => {
        const sub = cognitoSubs[id];
        if (!sub) throw new Error("Missing demo member mapping.");
        return sub;
      };
      if (!handover.requirement_ids?.length || handover.requirement_ids.some(id =>
        !SEED_REQUIREMENTS.some(r => r.requirement_id === id && r.handover_id === handover.handover_id))) {
        throw new Error("Invalid sample requirement linkage.");
      }
      const remappedSender = remap(handover.sender_user_id);
      const remappedRecipients = handover.recipient_user_ids.map(remap);
      const remappedAckBy = handover.acknowledged_by ? remap(handover.acknowledged_by) : null;

      try {
        await docClient.send(
          new PutCommand({
            TableName: handoversTable,
            Item: {
              ...handover,
              organisation_id: ORGANISATION_ID,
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
