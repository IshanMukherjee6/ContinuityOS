import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { runGraduationSimulation } from "../domain/graduationSimulator";
import {
  getAuthenticatedUser,
  HttpError,
  type AuthenticatedUser,
} from "../lib/auth";
import { DynamoSuccessionDataSource } from "../succession/dynamoRepository";
import type { SuccessionDataSource } from "../succession/repository";
import type { SimulationRequest } from "../succession/types";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function validateSimulationRequest(payload: unknown): SimulationRequest {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new HttpError(400, "INVALID_PAYLOAD", "Request body must be a JSON object.");
  }

  const raw = payload as Record<string, unknown>;
  if (
    !Array.isArray(raw.departing_member_ids) ||
    !raw.departing_member_ids.every(
      (id) => typeof id === "string" && id.trim().length > 0
    )
  ) {
    throw new HttpError(
      400,
      "VALIDATION_ERROR",
      "departing_member_ids must be an array of non-empty member ID strings."
    );
  }

  if (
    raw.department_id !== undefined &&
    raw.department_id !== null &&
    typeof raw.department_id !== "string"
  ) {
    throw new HttpError(
      400,
      "VALIDATION_ERROR",
      "department_id must be a string when provided."
    );
  }

  return {
    departing_member_ids: raw.departing_member_ids.map((id) => id.trim()),
    department_id:
      typeof raw.department_id === "string" && raw.department_id.trim()
        ? raw.department_id.trim()
        : undefined,
  };
}

export async function executeRunGraduationSimulation(
  dataSource: SuccessionDataSource,
  user: AuthenticatedUser,
  request: SimulationRequest
) {
  await dataSource.authorizeMember(user);
  const snapshot = await dataSource.loadSnapshot();
  return runGraduationSimulation({
    organisationId: snapshot.organisationId,
    organisationName: snapshot.organisationName,
    departments: snapshot.departments,
    members: snapshot.members,
    requirements: snapshot.requirements,
    processes: snapshot.processes,
    handovers: snapshot.handovers,
    departingMemberIds: request.departing_member_ids,
    departmentId: request.department_id,
  });
}

export async function runGraduationSimulationHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = getAuthenticatedUser(event);
    const parsedBody = event.body ? JSON.parse(event.body) : {};
    const request = validateSimulationRequest(parsedBody);
    const result = await executeRunGraduationSimulation(
      new DynamoSuccessionDataSource(),
      user,
      request
    );
    return jsonResponse(200, result);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(400, {
        error: "INVALID_JSON",
        message: "Malformed JSON request body.",
      });
    }
    return jsonResponse(500, {
      error: "INTERNAL_ERROR",
      message: "Failed to run graduation impact simulation.",
    });
  }
}
