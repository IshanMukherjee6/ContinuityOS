# Soumain (`s` Branch) — Succession Intelligence Handoff & Contracts

This document provides the exact API contracts, Lambda handler exports, DynamoDB resource requirements, and frontend component interfaces for **Knowledge Debt** and **Graduation Impact Simulator** implemented on branch `s`.

---

## 1. API Contracts (Checkpoint A / Task 9)

All routes use Cognito JWT Bearer authentication (`Authorization: Bearer <token>`) via API Gateway HTTP API (`getAuthenticatedUser(event)` in `backend/src/lib/auth.ts`).

### 1.1 `GET /readiness`
- **Query (optional):** `?departmentId=sponsorship`
- **Handler:** `dist/handlers/getReadiness.getReadinessHandler`
- **Auth:** Authenticated organisation user
- **200 Response Example:**
```json
{
  "organisation_id": "aster-robotics-society",
  "organisation_name": "Aster Robotics Society",
  "configured": true,
  "overall_readiness": 20,
  "knowledge_debt": 80,
  "risk_level": "critical",
  "total_weight": 300,
  "acknowledged_weight": 60,
  "formula": "Readiness = Sum(acknowledged requirement weights) / Sum(all required weights) × 100; Knowledge Debt = 100 − Readiness",
  "departments": [
    {
      "department_id": "sponsorship",
      "department_name": "Sponsorship",
      "configured": true,
      "total_weight": 100,
      "acknowledged_weight": 20,
      "readiness_score": 20,
      "knowledge_debt": 80,
      "risk_level": "critical",
      "requirement_count": 4,
      "acknowledged_count": 1,
      "missing_critical_count": 2
    }
  ],
  "missing_critical_requirements": [],
  "recommended_next_actions": [],
  "calculated_at": "2026-12-13T10:00:00.000Z"
}
```

### 1.2 `GET /requirements`
- **Query (optional):** `?departmentId=sponsorship`
- **Handler:** `dist/handlers/getRequirements.getRequirementsHandler`
- **200 Response:** `{ "organisation_id": string, "organisation_name": string, "requirements": KnowledgeRequirementView[] }`

### 1.3 `GET /simulator/context`
- **Handler:** `dist/handlers/getSimulatorContext.getSimulatorContextHandler`
- **200 Response:** `{ "organisation_id": string, "organisation_name": string, "departments": Department[], "members": SuccessionMember[], "processes": OperationalProcess[] }`

### 1.4 `POST /simulator/run`
- **Handler:** `dist/handlers/runGraduationSimulation.runGraduationSimulationHandler`
- **Request Body:**
```json
{
  "departing_member_ids": ["aster-lina"],
  "department_id": "sponsorship"
}
```
- **200 Response:** `SimulationResult` (containing `current_operational_readiness`, `projected_operational_readiness`, `current_knowledge_readiness`, `projected_knowledge_readiness`, `survived_acknowledged_count`, `affected_processes[]`, `missing_knowledge_dependencies[]`, `unassigned_responsibilities[]`, `unacknowledged_transfers[]`, `recommended_corrective_actions[]`).
- **Errors:** `400 VALIDATION_ERROR | INVALID_JSON | INVALID_PAYLOAD`, `401 UNAUTHORIZED`, `500 INTERNAL_ERROR`.

---

## 2. Requirement-to-Handover Linkage (For Ishan & Karan)
- Seeded requirements carry an explicit `handover_id` field (e.g. `req-spon-outreach` -> `aster-sponsors`).
- Additionally, `resolveRequirementViews` in `backend/src/domain/knowledgeDebt.ts` checks optional `handover.requirement_ids?: string[]` on records in `HandoverVault-Handovers`.
- **Requested compatible extension from Ishan:** Allow optional `requirement_ids?: string[]` on `Handover` in `backend/src/types/handover.ts` and `validateDraftInput` in `backend/src/lib/validation.ts` so newly created handovers automatically update Knowledge Debt upon recipient acknowledgement.
- A handover counts as acknowledged when `status === "Acknowledged"` (or `status === "Archived"` with `acknowledged_at !== null`). Draft and unacknowledged Shared handovers contribute `0`.

---

## 3. AWS Infrastructure & SAM Requirements (For Karan — `infra/template.yaml`)

### 3.1 New DynamoDB Table
Add **one** PAY_PER_REQUEST table:
- **Table Name:** `HandoverVault-Succession` (passed as env var `SUCCESSION_TABLE` in `Globals.Function.Environment.Variables`)
- **Primary Key:** `PK` (String, HASH), `SK` (String, RANGE)
- Auto-seeded on first read by `DynamoSuccessionDataSource` (`backend/src/succession/dynamoRepository.ts`) with **Aster Robotics Society** departments, fictional members, requirements, and operational processes.

### 3.2 Lambda Functions & IAM Permissions
1. `GetReadinessFunction`: `dist/handlers/getReadiness.getReadinessHandler` -> `GET /readiness`
   - Policies: `DynamoDBCrudPolicy` (for initial seed-if-empty) or `DynamoDBReadPolicy` on `SuccessionTable`, plus `DynamoDBReadPolicy` on `HandoversTable`.
2. `GetRequirementsFunction`: `dist/handlers/getRequirements.getRequirementsHandler` -> `GET /requirements`
   - Policies: `DynamoDBCrudPolicy` (initial seed) on `SuccessionTable`, `DynamoDBReadPolicy` on `HandoversTable`.
3. `GetSimulatorContextFunction`: `dist/handlers/getSimulatorContext.getSimulatorContextHandler` -> `GET /simulator/context`
   - Policies: `DynamoDBCrudPolicy` (initial seed) on `SuccessionTable`, `DynamoDBReadPolicy` on `HandoversTable`.
4. `RunGraduationSimulationFunction`: `dist/handlers/runGraduationSimulation.runGraduationSimulationHandler` -> `POST /simulator/run`
   - Policies: `DynamoDBCrudPolicy` (initial seed) on `SuccessionTable`, `DynamoDBReadPolicy` on `HandoversTable`.

### 3.3 Backend NPM Dependencies Needed in Ishan's `backend/package.json`
No new packages beyond what `main` already uses:
- `@aws-sdk/client-dynamodb`
- `@aws-sdk/lib-dynamodb`
- `@types/aws-lambda`

---

## 4. Frontend Feature Module Exports (For Karan — `frontend/src/App.tsx`)

No extra npm packages are required beyond `react`, `react-dom`, and `react-router-dom`.

1. **Knowledge Debt Module:** `frontend/src/features/knowledge-debt/index.ts`
   - Exports `KnowledgeDebtPanel` (`KnowledgeDebtPanelProps`) and `buildLocalFixtureReadiness`.
   - Props: `fetchReadiness`, `fetchRequirements`, `handovers`, `onSelectHandover`, `onCreateHandoverForRequirement`, `modeLabel`.
2. **Graduation Simulator Module:** `frontend/src/features/graduation-simulator/index.ts`
   - Exports `GraduationSimulatorPanel` (`GraduationSimulatorPanelProps`), `getLocalSimulatorContext`, `runLocalSimulation`.
   - Props: `fetchContext`, `runSimulation`, `handovers`, `onSelectHandover`, `onCreateHandoverForRequirement`, `modeLabel`.
