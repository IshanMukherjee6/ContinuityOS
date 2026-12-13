import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import {
  getAuthenticatedUser,
  HttpError,
  type AuthenticatedUser,
} from "../lib/auth";
import { DynamoSuccessionDataSource } from "../succession/dynamoRepository";
import type { SuccessionDataSource } from "../succession/repository";
import type { SimulatorContextResponse } from "../succession/types";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function executeGetSimulatorContext(
  dataSource: SuccessionDataSource,
  user: AuthenticatedUser
): Promise<SimulatorContextResponse> {
  await dataSource.authorizeMember(user);
  const snapshot = await dataSource.loadSnapshot(undefined, false);
  return {
    organisation_id: snapshot.organisationId,
    organisation_name: snapshot.organisationName,
    departments: snapshot.departments,
    members: snapshot.members.map(({ member_id, name, role_title, designation, department_id }) =>
      ({ member_id, name, role_title, designation, department_id })),
    processes: snapshot.processes,
  };
}

export async function getSimulatorContextHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const context = await executeGetSimulatorContext(
      new DynamoSuccessionDataSource(),
      user
    );
    return jsonResponse(200, context);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, {
      error: "INTERNAL_ERROR",
      message: "Failed to load simulator context.",
    });
  }
}
