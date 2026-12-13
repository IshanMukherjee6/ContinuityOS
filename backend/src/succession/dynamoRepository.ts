import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import { ORGANISATION_ID, ORGANISATION_NAME } from "./fixtures";
import {
  buildSeedDynamoItems,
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

export class DynamoSuccessionDataSource implements SuccessionDataSource {
  async loadSnapshot(departmentId?: string): Promise<SuccessionSnapshot> {
    const pk = `ORG#${ORGANISATION_ID}`;
    let items = await this.queryOrgItems(pk);

    // Seed Aster Robotics Society definitions once if succession table is empty
    if (items.length === 0) {
      const seedItems = buildSeedDynamoItems(ORGANISATION_ID);
      await Promise.all(
        seedItems.map((item) =>
          docClient.send(
            new PutCommand({
              TableName: SUCCESSION_TABLE,
              Item: item,
              ConditionExpression:
                "attribute_not_exists(PK) AND attribute_not_exists(SK)",
            })
          ).catch(() => undefined)
        )
      );
      items = await this.queryOrgItems(pk);
    }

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

  private async queryOrgItems(pk: string): Promise<SuccessionItem[]> {
    const res = await docClient.send(
      new QueryCommand({
        TableName: SUCCESSION_TABLE,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": pk },
      })
    );
    return (res.Items ?? []) as SuccessionItem[];
  }
}
