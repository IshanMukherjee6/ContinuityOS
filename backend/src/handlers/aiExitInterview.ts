import { organisationUser } from "../lib/organisation";
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { assertCanEditHandover, HttpError } from "../lib/auth";
import { getHandoverById } from "../lib/dynamo";
import {
  buildInterviewPrompt,
  configuredModel,
  invokeSummaryModel,
  parseAndValidateInterviewOutput,
  validateInterviewRequest,
} from "../lib/ai";

function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function aiExitInterviewHandler(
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

    assertCanEditHandover(user.userId, handover);

    configuredModel();
    const parsedBody = event.body ? JSON.parse(event.body) : {};
    const input = validateInterviewRequest(parsedBody);

    await user.validateRequirements(input.requirements.map(r => r.requirement_id));
    const prompt = buildInterviewPrompt(handover, input);
    const rawOutput = await invokeSummaryModel(prompt);

    const allowedReqIds = new Set(input.requirements.map((r) => r.requirement_id));
    const validated = parseAndValidateInterviewOutput(rawOutput, allowedReqIds, input.history.length);

    return jsonResponse(200, validated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return jsonResponse(err.statusCode, { error: err.code, message: err.message });
    }
    if (err instanceof SyntaxError) {
      return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." });
    }
    return jsonResponse(503, {
      error: "AI_UNAVAILABLE",
      message: "AI Exit Interview is currently unavailable. Please continue manually.",
    });
  }
}
