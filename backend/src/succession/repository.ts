import { HttpError, type AuthenticatedUser } from "../lib/auth";
import {
  ORGANISATION_ID,
  ORGANISATION_NAME,
  SEED_DEPARTMENTS,
  SEED_HANDOVERS,
  SEED_MEMBERS,
  SEED_PROCESSES,
  SEED_REQUIREMENTS,
} from "./fixtures";
import type {
  Department,
  HandoverWithRequirements,
  KnowledgeRequirement,
  OperationalProcess,
  SuccessionMember,
} from "./types";

export interface SuccessionSnapshot {
  organisationId: string;
  organisationName: string;
  departments: Department[];
  members: SuccessionMember[];
  requirements: KnowledgeRequirement[];
  processes: OperationalProcess[];
  handovers: HandoverWithRequirements[];
}

export interface SuccessionDataSource {
  authorizeMember(user: AuthenticatedUser): Promise<SuccessionMember>;
  loadSnapshot(departmentId?: string, includeHandovers?: boolean): Promise<SuccessionSnapshot>;
}

export function matchAuthorisedMember(
  members: SuccessionMember[],
  user: AuthenticatedUser
): SuccessionMember {
  const bySub = members.find(
    (m) =>
      m.organisation_id === ORGANISATION_ID &&
      typeof m.cognito_sub === "string" &&
      m.cognito_sub.length > 0 &&
      m.cognito_sub === user.userId
  );
  if (bySub) return bySub;

  const byMemberId = members.find(
    (m) =>
      m.organisation_id === ORGANISATION_ID &&
      !m.cognito_sub &&
      m.member_id === user.userId
  );
  if (byMemberId) return byMemberId;

  throw new HttpError(
    403,
    "FORBIDDEN",
    "Authenticated user is not mapped to an authorised member of this organisation."
  );
}

/**
 * Strict production Cognito `sub` matcher.
 * Never trusts unverified email claims; requires explicit `cognito_sub === user.userId`.
 */
export function matchProductionCognitoMember(
  members: SuccessionMember[],
  user: AuthenticatedUser
): SuccessionMember {
  const matches = members.filter(
    (m) =>
      m.organisation_id === ORGANISATION_ID &&
      typeof m.cognito_sub === "string" &&
      m.cognito_sub.length > 0 &&
      m.cognito_sub === user.userId
  );
  if (matches.length !== 1) {
    throw new HttpError(
      403,
      "FORBIDDEN",
      "Authenticated Cognito subject is not mapped to an authorised organisation member."
    );
  }
  return matches[0];
}

/**
 * Filters scanned handover records so only records belonging to authorised
 * organisation members (`member_id` or mapped `cognito_sub`) are evaluated.
 */
export function filterHandoversForOrganisation(
  handovers: HandoverWithRequirements[],
  members: SuccessionMember[]
): HandoverWithRequirements[] {
  const allowedIds = new Set<string>();
  for (const m of members) {
    if (m.organisation_id !== ORGANISATION_ID) continue;
    allowedIds.add(m.member_id);
    if (typeof m.cognito_sub === "string" && m.cognito_sub.length > 0) {
      allowedIds.add(m.cognito_sub);
    }
  }

  return handovers.filter(
    (h) =>
      allowedIds.has(h.sender_user_id) ||
      (Array.isArray(h.recipient_user_ids) &&
        h.recipient_user_ids.some((id) => allowedIds.has(id)))
  );
}

export class InMemorySuccessionDataSource implements SuccessionDataSource {
  private readonly departments: Department[];
  private readonly members: SuccessionMember[];
  private readonly requirements: KnowledgeRequirement[];
  private readonly processes: OperationalProcess[];
  private readonly handovers: HandoverWithRequirements[];

  constructor(seed?: Partial<SuccessionSnapshot>) {
    this.departments = structuredClone(seed?.departments ?? SEED_DEPARTMENTS);
    this.members = structuredClone(seed?.members ?? SEED_MEMBERS);
    this.requirements = structuredClone(
      seed?.requirements ?? SEED_REQUIREMENTS
    );
    this.processes = structuredClone(seed?.processes ?? SEED_PROCESSES);
    this.handovers = structuredClone(seed?.handovers ?? SEED_HANDOVERS);
  }

  async authorizeMember(user: AuthenticatedUser): Promise<SuccessionMember> {
    return structuredClone(matchAuthorisedMember(this.members, user));
  }

  async loadSnapshot(departmentId?: string): Promise<SuccessionSnapshot> {
    return {
      organisationId: ORGANISATION_ID,
      organisationName: ORGANISATION_NAME,
      departments: structuredClone(this.departments),
      members: structuredClone(this.members),
      requirements: structuredClone(
        departmentId
          ? this.requirements.filter((r) => r.department_id === departmentId)
          : this.requirements
      ),
      processes: structuredClone(
        departmentId
          ? this.processes.filter((p) => p.department_id === departmentId)
          : this.processes
      ),
      handovers: structuredClone(this.handovers),
    };
  }
}

export interface CognitoSubMapping {
  "aster-lina"?: string;
  "aster-kai"?: string;
  "aster-noor"?: string;
  [memberId: string]: string | undefined;
}

/**
 * Generates single-table DynamoDB items for seeding `HandoverVault-Succession`
 * on initial AWS deployment (`PK = ORG#<orgId>`, `SK = DEPT#|MEMBER#|REQ#|PROC#`).
 */
export function buildSeedDynamoItems(
  orgId: string = ORGANISATION_ID,
  cognitoSubs: CognitoSubMapping = {}
) {
  const pk = `ORG#${orgId}`;
  return [
    ...SEED_DEPARTMENTS.map((d) => ({
      PK: pk,
      SK: `DEPT#${d.department_id}`,
      entity_type: "department",
      ...d,
    })),
    ...SEED_MEMBERS.map((m) => ({
      PK: pk,
      SK: `MEMBER#${m.member_id}`,
      entity_type: "member",
      ...m,
      organisation_id: orgId,
      cognito_sub: cognitoSubs[m.member_id] ?? m.cognito_sub ?? null,
    })),
    ...SEED_REQUIREMENTS.map((r) => ({
      PK: pk,
      SK: `REQ#${r.requirement_id}`,
      entity_type: "requirement",
      ...r,
    })),
    ...SEED_PROCESSES.map((p) => ({
      PK: pk,
      SK: `PROC#${p.process_id}`,
      entity_type: "process",
      ...p,
    })),
  ];
}
