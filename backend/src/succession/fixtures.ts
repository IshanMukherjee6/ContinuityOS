import type {
  Department,
  HandoverWithRequirements,
  KnowledgeRequirement,
  OperationalProcess,
  SuccessionMember,
} from "./types";

export const ORGANISATION_ID = "aster-robotics-society";
export const ORGANISATION_NAME = "Aster Robotics Society";

export const SEED_DEPARTMENTS: Department[] = [
  {
    department_id: "sponsorship",
    name: "Sponsorship",
    description:
      "Corporate outreach, partnership tiers, negotiation rules, and commitment verification.",
  },
  {
    department_id: "technical-operations",
    name: "Technical Operations",
    description:
      "Exhibition scoring display, demo kit hardware, deployment, and recovery runbooks.",
  },
  {
    department_id: "event-management",
    name: "Event Management",
    description:
      "Campus room approvals, safety procedures, and annual exhibition execution.",
  },
];

export const SEED_MEMBERS: SuccessionMember[] = [
  {
    member_id: "aster-lina",
    organisation_id: ORGANISATION_ID,
    name: "Lina Sen",
    email: "lina.sen@asterrobotics.example",
    role_title: "Outgoing Leader & Sponsorship Lead",
    designation: "outgoing",
    department_id: "sponsorship",
    cognito_sub: null,
  },
  {
    member_id: "aster-kai",
    organisation_id: ORGANISATION_ID,
    name: "Kai Rao",
    email: "kai.rao@asterrobotics.example",
    role_title: "Incoming Successor",
    designation: "incoming",
    department_id: "sponsorship",
    cognito_sub: null,
  },
  {
    member_id: "aster-noor",
    organisation_id: ORGANISATION_ID,
    name: "Noor Vale",
    email: "noor.vale@asterrobotics.example",
    role_title: "Technical Coordinator",
    designation: "coordinator",
    department_id: "technical-operations",
    cognito_sub: null,
  },
];

export const SEED_REQUIREMENTS: KnowledgeRequirement[] = [
  // Sponsorship (100 total weight)
  {
    requirement_id: "req-spon-outreach",
    department_id: "sponsorship",
    title: "Sponsor outreach and pitching process",
    description:
      "How partnership tiers are pitched and reviewed with the society treasurer.",
    weight: 30,
    critical: false,
    handover_id: "aster-sponsors",
  },
  {
    requirement_id: "req-spon-negotiation",
    department_id: "sponsorship",
    title: "Sponsorship negotiation strategy and concession boundaries",
    description:
      "Minimum tier commitments, naming rights sign-off rules, and fallback packages.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-spon-verification",
    department_id: "sponsorship",
    title: "Sponsorship commitment and payment verification",
    description:
      "Verifying signed partner letters and invoice receipt before publishing logos.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-spon-lessons",
    department_id: "sponsorship",
    title: "Lessons from winter showcase",
    description:
      "Partner feedback favouring guided tours over stage announcements.",
    weight: 20,
    critical: false,
    handover_id: "aster-lessons",
  },

  // Technical Operations (100 total weight)
  {
    requirement_id: "req-tech-scoring-display",
    department_id: "technical-operations",
    title: "Scoring display deployment and rehearsal procedure",
    description:
      "Pre-exhibition sample score rehearsal and spare display failover setup.",
    weight: 30,
    critical: true,
    handover_id: "aster-deployment",
  },
  {
    requirement_id: "req-tech-vendors",
    department_id: "technical-operations",
    title: "Vendor coordination for demo kits",
    description:
      "Checking motor and sensor inventory before requesting vendor quotes.",
    weight: 20,
    critical: false,
    handover_id: "aster-vendors",
  },
  {
    requirement_id: "req-tech-architecture",
    department_id: "technical-operations",
    title: "Exhibition hardware and software architecture",
    description:
      "Network layout, power distribution, and controller firmware versions.",
    weight: 25,
    critical: true,
    handover_id: null,
  },
  {
    requirement_id: "req-tech-recovery",
    department_id: "technical-operations",
    title: "Live troubleshooting and recovery playbook",
    description:
      "Emergency steps when telemetry or scoreboard links drop mid-demo.",
    weight: 25,
    critical: true,
    handover_id: null,
  },

  // Event Management (100 total weight)
  {
    requirement_id: "req-evt-approvals",
    department_id: "event-management",
    title: "Event approval procedures",
    description:
      "Submitting room plan templates with event briefs three weeks ahead.",
    weight: 40,
    critical: true,
    handover_id: "aster-approvals",
  },
  {
    requirement_id: "req-evt-exhibition",
    department_id: "event-management",
    title: "Annual robotics exhibition planning",
    description:
      "Separating the line-following track from visitor queues and volunteer staffing.",
    weight: 35,
    critical: true,
    handover_id: "aster-exhibition",
  },
  {
    requirement_id: "req-evt-safety",
    department_id: "event-management",
    title: "Campus battery and track safety clearance",
    description:
      "LiPo charging station containment and marshal briefing checklist.",
    weight: 25,
    critical: false,
    handover_id: null,
  },
];

export const SEED_PROCESSES: OperationalProcess[] = [
  {
    process_id: "proc-secure-sponsorship",
    name: "Secure event sponsorship",
    description:
      "Pitch, negotiate, and verify corporate partnerships for the showcase.",
    department_id: "sponsorship",
    responsible_member_id: "aster-lina",
    assigned_successor_id: "aster-kai",
    required_requirement_ids: [
      "req-spon-outreach",
      "req-spon-negotiation",
      "req-spon-verification",
    ],
  },
  {
    process_id: "proc-scoring-display",
    name: "Operate exhibition scoring display",
    description:
      "Deploy, rehearse, and recover live scoring hardware during exhibitions.",
    department_id: "technical-operations",
    responsible_member_id: "aster-noor",
    assigned_successor_id: "aster-lina",
    required_requirement_ids: [
      "req-tech-scoring-display",
      "req-tech-recovery",
    ],
  },
  {
    process_id: "proc-annual-exhibition",
    name: "Organise annual robotics exhibition",
    description:
      "Obtain campus room approvals, run volunteer stations, and enforce safety.",
    department_id: "event-management",
    responsible_member_id: "aster-lina",
    assigned_successor_id: null,
    required_requirement_ids: [
      "req-evt-approvals",
      "req-evt-exhibition",
      "req-evt-safety",
    ],
  },
];

/**
 * Fictional sample handovers aligned with feature/succession-intelligence mocks
 * for standalone domain testing and local development.
 */
export const SEED_HANDOVERS: HandoverWithRequirements[] = [
  {
    handover_id: "aster-sponsors",
    title: "Sponsor outreach and negotiation",
    description: "Review the proposal with the treasurer",
    category: "Sponsorship",
    priority: "High",
    status: "Draft",
    sender_user_id: "aster-lina",
    recipient_user_ids: ["aster-kai"],
    context: "Offer workshop sponsorship before proposing naming rights.",
    completed_work: ["Outlined two partnership tiers"],
    pending_tasks: [
      {
        id: "aster-sponsors-task",
        title: "Review the proposal with the treasurer",
        description: "",
        status: "Blocked",
        due_date: null,
        owner: "aster-kai",
      },
    ],
    blockers: ["The society budget is awaiting approval."],
    decisions: [],
    references: [],
    created_at: "2026-11-22T08:00:00.000Z",
    updated_at: "2026-11-22T08:00:00.000Z",
    shared_at: null,
    acknowledged_at: null,
    requirement_ids: ["req-spon-outreach"],
  },
  {
    handover_id: "aster-deployment",
    title: "Deployment and maintenance of the scoring display",
    description: "Schedule the auditorium rehearsal",
    category: "Technical Operations",
    priority: "Critical",
    status: "Shared",
    sender_user_id: "aster-noor",
    recipient_user_ids: ["aster-lina"],
    context:
      "Run a rehearsal with sample scores before each exhibition. Keep a spare display ready.",
    completed_work: ["Tested the scoreboard in the lab"],
    pending_tasks: [
      {
        id: "aster-deployment-task",
        title: "Schedule the auditorium rehearsal",
        description: "",
        status: "Pending",
        due_date: null,
        owner: "aster-lina",
      },
    ],
    blockers: [],
    decisions: [],
    references: [],
    created_at: "2026-11-21T08:00:00.000Z",
    updated_at: "2026-11-21T09:00:00.000Z",
    shared_at: "2026-11-21T09:00:00.000Z",
    acknowledged_at: null,
    requirement_ids: ["req-tech-scoring-display"],
  },
  {
    handover_id: "aster-exhibition",
    title: "Annual robotics exhibition planning",
    description: "Assign two volunteers to each demo station",
    category: "Event Management",
    priority: "High",
    status: "Shared",
    sender_user_id: "aster-lina",
    recipient_user_ids: ["aster-kai"],
    context: "Separate the line-following track from the visitor queue.",
    completed_work: ["Reserved the main hall"],
    pending_tasks: [
      {
        id: "aster-exhibition-task",
        title: "Assign two volunteers to each demo station",
        description: "",
        status: "Blocked",
        due_date: null,
        owner: "aster-kai",
      },
    ],
    blockers: ["Waiting for the final team count."],
    decisions: [],
    references: [],
    created_at: "2026-11-20T08:00:00.000Z",
    updated_at: "2026-11-20T09:00:00.000Z",
    shared_at: "2026-11-20T09:00:00.000Z",
    acknowledged_at: null,
    requirement_ids: ["req-evt-exhibition"],
  },
  {
    handover_id: "aster-vendors",
    title: "Vendor coordination for demo kits",
    description: "Confirm the spare sensor quantities",
    category: "Technical Operations",
    priority: "Medium",
    status: "Draft",
    sender_user_id: "aster-lina",
    recipient_user_ids: ["aster-kai"],
    context: "Check the component inventory before requesting quotes.",
    completed_work: ["Counted the reusable motors"],
    pending_tasks: [
      {
        id: "aster-vendors-task",
        title: "Confirm the spare sensor quantities",
        description: "",
        status: "Pending",
        due_date: null,
        owner: "aster-kai",
      },
    ],
    blockers: [],
    decisions: [],
    references: [],
    created_at: "2026-11-19T08:00:00.000Z",
    updated_at: "2026-11-19T08:00:00.000Z",
    shared_at: null,
    acknowledged_at: null,
    requirement_ids: ["req-tech-vendors"],
  },
  {
    handover_id: "aster-approvals",
    title: "Event approval procedures",
    description: "Confirm the faculty review date",
    category: "Event Management",
    priority: "High",
    status: "Acknowledged",
    sender_user_id: "aster-lina",
    recipient_user_ids: ["aster-kai"],
    context: "Submit the room plan with the event brief three weeks in advance.",
    completed_work: ["Prepared a room plan template"],
    pending_tasks: [
      {
        id: "aster-approvals-task",
        title: "Confirm the faculty review date",
        description: "",
        status: "Pending",
        due_date: null,
        owner: "aster-kai",
      },
    ],
    blockers: [],
    decisions: [],
    references: [],
    created_at: "2026-11-18T08:00:00.000Z",
    updated_at: "2026-11-18T10:00:00.000Z",
    shared_at: "2026-11-18T09:00:00.000Z",
    acknowledged_at: "2026-11-18T10:00:00.000Z",
    acknowledged_by: "aster-kai",
    requirement_ids: ["req-evt-approvals"],
  },
  {
    handover_id: "aster-lessons",
    title: "Lessons from the winter showcase",
    description: "Include guided tours in the next brief",
    category: "Sponsorship",
    priority: "Low",
    status: "Archived",
    sender_user_id: "aster-lina",
    recipient_user_ids: ["aster-kai"],
    context:
      "Partners preferred small guided tours to a single stage announcement.",
    completed_work: ["Collected the partner feedback"],
    pending_tasks: [
      {
        id: "aster-lessons-task",
        title: "Include guided tours in the next brief",
        description: "",
        status: "Pending",
        due_date: null,
        owner: "aster-kai",
      },
    ],
    blockers: [],
    decisions: [],
    references: [],
    created_at: "2026-11-17T08:00:00.000Z",
    updated_at: "2026-11-17T11:00:00.000Z",
    shared_at: "2026-11-17T09:00:00.000Z",
    acknowledged_at: "2026-11-17T10:00:00.000Z",
    acknowledged_by: "aster-kai",
    requirement_ids: ["req-spon-lessons"],
  },
];
