import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { resolveRequirementViews } from "../domain/knowledgeDebt";
import {
  getAuthenticatedUser,
  HttpError,
  type AuthenticatedUser,
} from "../lib/auth";
import { DynamoSuccessionDataSource } from "../succession/dynamoRepository";
import type { SuccessionDataSource } from "../succession/repository";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function executeGetRequirements(
  dataSource: SuccessionDataSource,
  user: AuthenticatedUser,
  departmentId?: string
) {
  await dataSource.authorizeMember(user);
  const snapshot = await dataSource.loadSnapshot(departmentId);
  const requirements = resolveRequirementViews({
    departments: snapshot.departments,
    requirements: snapshot.requirements,
    handovers: snapshot.handovers,
  });

  return {
    organisation_id: snapshot.organisationId,
    organisation_name: snapshot.organisationName,
    requirements,
  };
}

export async function getRequirementsHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const departmentId = event.queryStringParameters?.departmentId;
    const payload = await executeGetRequirements(
      new DynamoSuccessionDataSource(),
      user,
      departmentId
    );
    return jsonResponse(200, payload);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, {
      error: "INTERNAL_ERROR",
      message: "Failed to retrieve knowledge requirements.",
    });
  }
}
