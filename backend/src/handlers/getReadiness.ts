import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { calculateReadinessReport } from "../domain/knowledgeDebt";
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

export async function executeGetReadiness(
  dataSource: SuccessionDataSource,
  user: AuthenticatedUser,
  departmentId?: string
) {
  await dataSource.authorizeMember(user);
  const snapshot = await dataSource.loadSnapshot(departmentId);
  const scopedDepartments = departmentId
    ? snapshot.departments.filter((d) => d.department_id === departmentId)
    : snapshot.departments;

  return calculateReadinessReport({
    organisationId: snapshot.organisationId,
    organisationName: snapshot.organisationName,
    departments: scopedDepartments,
    requirements: snapshot.requirements,
    handovers: snapshot.handovers,
  });
}

export async function getReadinessHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const departmentId = event.queryStringParameters?.departmentId;
    const report = await executeGetReadiness(
      new DynamoSuccessionDataSource(),
      user,
      departmentId
    );
    return jsonResponse(200, report);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(500, {
      error: "INTERNAL_ERROR",
      message: "Failed to calculate Knowledge Debt and readiness.",
    });
  }
}
