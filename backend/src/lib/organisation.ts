import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { getAuthenticatedUser, HttpError } from "./auth";
import { DynamoSuccessionDataSource } from "../succession/dynamoRepository";
import { matchProductionCognitoMember } from "../succession/repository";

export async function organisationUser(event: APIGatewayProxyEventV2) {
  const user = getAuthenticatedUser(event);
  const source = new DynamoSuccessionDataSource();
  const members = await source.listMembers();
  const member = matchProductionCognitoMember(members, user);
  return {
    ...user,
    organisationId: member.organisation_id,
    validateRequirements: (ids?: string[]) => source.validateRequirements(ids),
    recipients(ids: string[]) {
      return ids.map(id => {
        const matches = members.filter(m => m.member_id === id || m.cognito_sub === id);
        const sub = matches[0]?.cognito_sub;
        if (matches.length !== 1 || !sub || sub === user.userId ||
            members.filter(m => m.cognito_sub === sub).length !== 1) {
          throw new HttpError(400, "INVALID_RECIPIENT", "Choose another mapped organisation member.");
        }
        return sub;
      });
    },
  };
}
