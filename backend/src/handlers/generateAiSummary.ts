import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanReadHandover, HttpError } from "../lib/auth";
import { getHandoverById } from "../lib/dynamo";
import {
  buildSanitizedAiPrompt,
  configuredModel,
  invokeSummaryModel,
  parseAndValidateAiOutput,
} from "../lib/ai";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function generateAiSummaryHandler(
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> {
  try {
    const user = await organisationUser(event);
    const handoverId = event.pathParameters?.handoverId;
    if (!handoverId) {
      throw new HttpError(400, "MISSING_ID", "handoverId path parameter is required.");
    }

    const handover = await getHandoverById(handoverId, user.organisationId);
    if (!handover) {
      throw new HttpError(404, "NOT_FOUND", "Handover not found.");
    }

    assertCanReadHandover(user.userId, handover);

    configuredModel();
    const prompt = buildSanitizedAiPrompt(handover);
    const rawOutput = await invokeSummaryModel(prompt);
    const validated = parseAndValidateAiOutput(rawOutput);

    return jsonResponse(200, validated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    return jsonResponse(503, {
      error: "AI_UNAVAILABLE",
      message: "AI summary is currently unavailable. Please continue manually.",
    });
  }
}
