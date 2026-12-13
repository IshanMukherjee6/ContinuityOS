# Soumain (`s` Branch) — Final Integration Handoff & Closure Report

**Project:** ContinuityOS (AWS CodeQuest 2026 — Track 7: Handover Vault)
**Branch:** `s` (`origin/s`)
**Previous Checkpoint:** `17ad88033f35133dabfdac6151c6032dafea4f53`
**Status** — Integrated into `integration/release`. This handoff records Soumain's branch work.
Use the [release runbook](F08_DEPLOYMENT.md) for current deployment and seed instructions.

---

## 1. Exact Files Created / Updated on Branch `s`
- **Backend Domain:**
  - `backend/src/domain/knowledgeDebt.ts`
  - `backend/src/domain/graduationSimulator.ts`
- **Backend Succession Model, Fixtures, Persistence & Seeder:**
  - `backend/src/succession/types.ts`
  - `backend/src/succession/fixtures.ts`
  - `backend/src/succession/repository.ts`
  - `backend/src/succession/dynamoRepository.ts`
  - `backend/src/succession/seedCli.ts` *(executable idempotent seed CLI)*
- **Backend Lambda Handlers:**
  - `backend/src/handlers/getReadiness.ts`
  - `backend/src/handlers/getRequirements.ts`
  - `backend/src/handlers/getSimulatorContext.ts`
  - `backend/src/handlers/runGraduationSimulation.ts`
- **Frontend Feature Modules (`frontend/src/features/`):**
  - `frontend/src/features/knowledge-debt/` (`index.ts`, `KnowledgeDebtPanel.tsx`, `mockData.ts`, `types.ts`, `knowledgeDebt.css`)
  - `frontend/src/features/graduation-simulator/` (`index.ts`, `GraduationSimulatorPanel.tsx`, `mockEngine.ts`, `types.ts`, `graduationSimulator.css`)
- **Tests:**
  - `backend/tests/succession/knowledgeDebt.test.ts`
  - `backend/tests/succession/graduationSimulator.test.ts`
  - `backend/tests/succession/handlers.test.ts`
  - `backend/tests/succession/frontendModules.test.ts`

---

## 2. Historical teammate test report (before integration)
- **Test Command:** `tsx --test backend/tests/succession/*.test.ts` -> **20/20 passed** (`pass 20, fail 0, skipped 0`, `246.37ms`).
- **Strict Typecheck:** `tsc --noEmit --strict` -> **`BACKEND_TSC=0`**, **`FRONTEND_TSC=0`** (verified across domain, DynamoDB repository, all 4 Lambda handlers, and both React TSX feature modules).
- **Verified Coverage:**
  - Knowledge Debt boundaries (`<40` critical, `40–59` high, `60–79` moderate, `>=80` ready, `null` `not_configured`), zero/partial/full completion, duplicate protection, missing critical items surfaced at `>=80%`, invalid/zero weights returning `not_configured`.
  - Full `requirement_ids` handover lifecycle (`Missing -> Draft -> Shared -> Acknowledged`) recalculating Sponsorship readiness (`20% -> 45%`) and resolving Graduation Simulator risk.
  - Cognito `sub` -> `SuccessionMember` mapping, unmapped Cognito `sub` rejection (`403 FORBIDDEN`), and email impersonation protection once `cognito_sub` is bound.
  - Empty DynamoDB table returning `configured: false` / `not_configured` (never silently substituting fictional data).
  - Exact response key parity between backend handlers (`ReadinessReport`, `KnowledgeRequirementView`, `SimulatorContextResponse`, `SimulationResult`) and frontend TypeScript interfaces.

---

## 3. Closure of Karan's 8 Final Requirements

### 3.1 `requirement_ids` Linkage & Readiness Recalculation (Requirements #1 & #2)
- `resolveRequirementViews` (`backend/src/domain/knowledgeDebt.ts`) resolves each requirement against `HandoversTable` via **both** `req.handover_id === handover.handover_id` **and** `handover.requirement_ids?.includes(req.requirement_id)`.
- Only handovers with `status === "Acknowledged"` (or `status === "Archived"` with `acknowledged_at !== null`) contribute weight. `Draft` and unacknowledged `Shared` handovers contribute `0`.
- F06B persists up to 50 distinct organisation requirement IDs (128 characters each). Omitted links survive PATCH. An explicit array replaces them and [] clears them, including legacy reverse pointers.

### 3.2 Production Cognito `sub` Mapping & Organisation Authorisation (Requirement #3)
- `SuccessionMember` includes `organisation_id: string` and `cognito_sub: string | null`.
- All 4 Lambda handlers call `getAuthenticatedUser(event)` (`401` if unauthenticated) followed by `await dataSource.authorizeMember(user)` (`403 FORBIDDEN` if not mapped):
  - **Production DynamoDB mode (`matchProductionCognitoMember`):** Strictly requires `member.cognito_sub === user.userId` (`claims.sub`). Does **not** fall back to unverified `email` claims and rejects ID tokens at the API boundary.
  - Paginated OrganisationIndex queries retrieve only handover metadata. Legacy records without organisation_id require a trusted migration before visibility.

### 3.3 Executable Idempotent Seed Instructions & Cognito Binding (Requirements #4 & #5)
- Seeding is **explicit** (never run silently inside live read/simulation handlers).
- **Module:** `backend/src/succession/dynamoRepository.ts` (`seedSuccessionData`) and CLI `backend/src/succession/seedCli.ts`.
- Obtain `AWS_REGION`, `SUCCESSION_TABLE` and `HANDOVERS_TABLE` from the integrated SAM stack outputs. Retrieve each actual Cognito `sub` after creating the approved demo accounts.
- Bind all three unique Cognito UUIDs in one conditional transaction. An existing different binding blocks the operation. Other rows use conditional inserts. Only --with-handovers or SEED_SAMPLE_HANDOVERS=true requests sample handovers.
- **Command to execute using your actual deployed SAM stack outputs (do NOT run until stack is deployed):**
  ```powershell
  $env:AWS_REGION="<deployed-sam-region>"
  $env:SUCCESSION_TABLE="<stack-output-SuccessionTableName>"
  $env:HANDOVERS_TABLE="<stack-output-HandoversTableName>"
  $env:COGNITO_SUB_LINA="<cognito-sub-for-lina>"
  $env:COGNITO_SUB_KAI="<cognito-sub-for-kai>"
  $env:COGNITO_SUB_NOOR="<cognito-sub-for-noor>"
  $env:SEED_SAMPLE_HANDOVERS="true"
  node backend/dist/succession/seedCli.js
  ```

### 3.4 Live Production Mode Strict Non-Fallback Guarantee (Requirement #6)
- **Backend:** `DynamoSuccessionDataSource.loadSnapshot()` strictly reads `SUCCESSION_TABLE` and `HANDOVERS_TABLE` and **never** injects fictional fixtures at runtime. Unmapped callers receive 403. Authorised members with no requirements receive an unconfigured report.
- **Frontend:** Both `KnowledgeDebtPanel` and `GraduationSimulatorPanel` accept `liveMode?: boolean` (and auto-detect live fetchers). When `liveMode` is `true` (or live fetchers are supplied) and a request fails or fetchers are missing, they display an error alert and **never** fall back to `mockData.ts` or `mockEngine.ts`.

---

## 4. API, Lambda & Integration Reference (Verified Parity — Requirements #7 & #8)

### API Routes (Cognito JWT Authorizer Required)
- `GET /readiness` (`?departmentId=...` optional) -> `dist/handlers/getReadiness.getReadinessHandler`
- `GET /requirements` (`?departmentId=...` optional) -> `dist/handlers/getRequirements.getRequirementsHandler`
- `GET /simulator/context` -> `dist/handlers/getSimulatorContext.getSimulatorContextHandler`
- `POST /simulator/run` -> `dist/handlers/runGraduationSimulation.runGraduationSimulationHandler`

### DynamoDB & IAM Requirements (`infra/template.yaml`)
- Add stack-named SuccessionTable (PAY_PER_REQUEST, PK String HASH, SK String RANGE).
- Add `SUCCESSION_TABLE: !Ref SuccessionTable` to `Globals.Function.Environment.Variables`.
- Grant all API functions Query on SuccessionTable. Only readiness, requirements and simulation run need Query on HandoversTable/index/OrganisationIndex. Context loads no handovers.

### Frontend Props (`frontend/src/features/`)
- `KnowledgeDebtPanel`: `{ liveMode?, fetchReadiness?, fetchRequirements?, handovers?, onSelectHandover?, onCreateHandoverForRequirement?, modeLabel? }`
- `GraduationSimulatorPanel`: `{ liveMode?, fetchContext?, runSimulation?, handovers?, onSelectHandover?, onCreateHandoverForRequirement?, modeLabel? }`

### F06C and F07 integration

Use the four routes above with existing authenticated apiRequest and stable
callbacks. Pass liveMode=true in production. Only the explicit local demo supplies
fixture handovers. Live errors must remain visible. Populate production selections
from context. Pass onSelectHandover(id) and onCreateHandoverForRequirement(departmentId,
requirementId). Preserve requirement_ids through draft edits. Refresh both panels
after saves, sharing and acknowledgement, allowing for eventual GSI propagation.

- fetchReadiness() returns ReadinessReport. Both GETs accept optional departmentId.
- fetchRequirements(departmentId?) unwraps requirements from
  {organisation_id, organisation_name, requirements} into KnowledgeRequirementView[].
- fetchContext() returns SimulatorContextResponse with organisation_id,
  organisation_name, departments, processes and members. Members expose only
  member_id, name, role_title, designation and department_id. Use a member_id for
  recipient_user_ids. The server resolves a single mapped successor and persists
  their subject. No directory email or Cognito subject is required by the selector.
- runSimulation({departing_member_ids: string[], department_id?: string}) returns
  SimulationResult. Keep role assignment risks separate from knowledge coverage.

Add GetReadinessFunction, GetRequirementsFunction, GetSimulatorContextFunction and
RunGraduationSimulationFunction in the route order above. Keep SenderIndex and
StatusIndex. Add organisation_id (String HASH, no sort key) to HandoversTable's
attribute definitions and OrganisationIndex. Use INCLUDE projection with status,
acknowledged_at and requirement_ids. The two key attributes are automatic.
All new and seeded handovers carry organisation_id. No Scan or API seed writes.

Keep ApiUrl, UserPoolId, UserPoolClientId, AttachmentsBucketName and DeploymentRegion.
Expose HandoversTableName and SuccessionTableName using Ref. Set AWS_REGION from
DeploymentRegion and the two table variables from their respective outputs.
Use an explicit seed identity with UpdateItem and PutItem on SuccessionTable,
plus HandoversTable PutItem only for optional samples. No runtime seeding.
