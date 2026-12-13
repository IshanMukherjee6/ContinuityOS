import { DynamoDBDocumentClient, QueryCommand, type QueryCommandInput } from "@aws-sdk/lib-dynamodb";

export async function queryAll<T>(client: DynamoDBDocumentClient, input: QueryCommandInput): Promise<T[]> {
  const rows: T[] = [];
  let cursor: QueryCommandInput["ExclusiveStartKey"];
  do {
    const page = await client.send(new QueryCommand({ ...input, ExclusiveStartKey: cursor }));
    rows.push(...(page.Items ?? []) as T[]);
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return rows;
}
