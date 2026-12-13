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
  loadSnapshot(departmentId?: string): Promise<SuccessionSnapshot>;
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

/**
 * Generates single-table DynamoDB items for seeding `HandoverVault-Succession`
 * on initial AWS deployment (`PK = ORG#<orgId>`, `SK = DEPT#|MEMBER#|REQ#|PROC#`).
 */
export function buildSeedDynamoItems(orgId: string = ORGANISATION_ID) {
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
