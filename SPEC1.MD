# SPEC1 — Ishan's Backend & AI Exit Interview Specification

**Project:** ContinuityOS  
**Competition:** AWS CodeQuest 2026 — Track 7: Handover Vault  
**Repository:** IshanMukherjee6/ContinuityOS  
**Branch:** ISHAN  
**Owner:** Ishan  
**Role:** Core Backend and AI Exit Interview Owner  
**Document type:** Requirements, architecture boundaries, API contracts to agree, testing plan, and delivery checklist. No application source code is included.  
**Status:** Updated to align with AWS-02.pdf. Verify implementation details and shared contracts with the relevant owners before coding.

---

## 1. Purpose and source of authority

This document defines Ishan's assigned work on the ISHAN branch and translates the revised team assignment in AWS-02.pdf into an implementation specification.

### Authoritative ownership split

- **Ishan (ISHAN):** core backend, backend build configuration, handover lifecycle, attachment backend, authorization, AI Exit Interview backend, and the isolated AI Exit Interview frontend feature module.
- **Karan (feature/succession-intelligence):** existing frontend foundation, shared UI and application shell, routing, Cognito frontend integration, central frontend API client, AWS SAM infrastructure, AWS deployment, and final integration.
- **Soumain (s):** Knowledge Debt and Graduation Impact Simulator, including their data model, deterministic logic, APIs, tests, and isolated frontend feature modules.

AWS-02 uses the word “you” for Karan in its team assignment. In this specification, Karan always means the frontend/AWS/integration owner; it does not mean Ishan.

The earlier AI/ML-only scope is superseded by this revised ownership assignment. Its useful Bedrock, prompt, structured-output, evaluation, and safety requirements remain applicable to the AI Exit Interview.

### Source priority

1. AWS-02.pdf defines revised ownership, branch responsibilities, immediate tasks, and integration rules.
2. The existing Master Blueprint defines product vision and the three differentiators.
3. Existing SPEC.md and the current repository define the technical baseline and existing behavior.
4. This SPEC1 records Ishan's assigned requirements. It does not override shared architecture or contracts without team agreement.

If sources conflict, raise the conflict with the relevant owner. Do not silently redesign shared architecture.

**This is a specification/documentation update only. No application source code is included or authorized by this document.**

---

## 2. Product context

ContinuityOS is an institutional memory and succession intelligence platform for student organisations.

**Tagline:** People graduate. Knowledge shouldn't.

The platform preserves operational knowledge, transfers responsibilities, and helps an incoming team understand whether it can continue operating without the outgoing team.

The three differentiators are:

1. **Knowledge Debt Engine:** deterministically measures required knowledge that has not been acknowledged by a successor.
2. **Graduation Impact Simulator:** deterministically identifies processes that become vulnerable when selected members or roles leave.
3. **AI Exit Interview:** helps outgoing leaders express operational knowledge, identifies gaps, and suggests relevant follow-up questions.

Ishan owns the core handover backend that supports the platform and the AI Exit Interview. Soumain owns the first two differentiators. AI must not calculate authoritative readiness, determine simulator risk, or independently mark knowledge as transferred or acknowledged.

For the hackathon MVP, use fictional organisation records and sample data. Do not collect real personal, financial, medical, or credential information.

---

## 3. Current repository baseline and known audit findings

The repository is IshanMukherjee6/ContinuityOS; the assigned branch is ISHAN.

The AWS-02 audit snapshot identified:

| Area | Audit finding | Required action |
|---|---|---|
| Backend package manifest | Missing backend/package.json | Create/complete backend package configuration |
| Backend TypeScript configuration | Missing backend/tsconfig.json | Create/complete TypeScript configuration (emitting `dist/handlers/*.js` to match `infra/template.yaml`) |
| Generated dependencies | node_modules tracked | Remove generated dependencies from Git tracking safely |
| Root package manifests | Root package files present | Verify whether accidental before removing; do not assume |
| Core handover handlers | Existing work is reusable but incomplete/unverified | Inspect, preserve, complete and test |
| Cognito/authentication | Placeholder or incomplete behavior identified | Enforce backend identity and object-level authorization; coordinate Cognito integration with Karan |
| AI Exit Interview | Partially implemented | Preserve and complete |
| Attachment lifecycle | Metadata may be marked committed before upload verification | Implement PendingUpload → upload → verification → Committed |
| AI authorization | Authorization issue identified | Restrict interview access to authorized users who may edit the relevant draft |
| Shared frontend API client | Uncoordinated changes identified | Coordinate with Karan; do not independently own or change it |
| SAM template | Uncoordinated changes identified | Coordinate with Karan; do not independently own or change it |

The audit is a snapshot, not proof of the current state after later teammate changes. Inspect the current branch before implementation and record actual findings. Preserve useful work; do not restart the repository.

The current ISHAN branch contains backend handler, library, and type areas, including handover lifecycle handlers, attachment handling, AI summary, AI Exit Interview, authorization, DynamoDB, S3, validation, and handover types. Their presence does not prove that they compile, are secure, or work end to end.

---

## 4. Scope and file ownership

### 4.1 Files and areas Ishan owns

Backend build configuration:

- backend/package.json
- backend/package-lock.json
- backend/tsconfig.json

Core backend:

- backend/src/handlers/createHandover.ts
- backend/src/handlers/getHandover.ts
- backend/src/handlers/listHandovers.ts
- backend/src/handlers/updateHandover.ts
- backend/src/handlers/shareHandover.ts
- backend/src/handlers/acknowledgeHandover.ts
- backend/src/handlers/archiveHandover.ts
- backend/src/handlers/attachments.ts
- backend/src/handlers/generateAiSummary.ts
- backend/src/handlers/aiExitInterview.ts
- backend/src/lib/
- backend/src/types/handover.ts
- Ishan's dedicated backend test files (e.g., `backend/tests/` or `backend/src/**/*.test.ts`)

AI Exit Interview frontend feature:

- frontend/src/features/exit-interview/

Ishan may maintain his assigned API-contract and implementation documentation sections after coordinating with the team. Shared documentation changes must be communicated to the relevant owners.

### 4.2 Files Ishan must not independently change

Karan exclusively owns:

- frontend/src/App.tsx
- frontend/src/api/client.ts
- frontend/package.json and shared frontend configuration
- Shared routing, application shell, and shared authentication integration
- infra/template.yaml
- AWS deployment and final integration branch

Soumain owns:

- backend/src/domain/knowledgeDebt.ts
- backend/src/domain/graduationSimulator.ts
- backend/src/succession/
- His succession feature handlers and fixtures
- frontend/src/features/knowledge-debt/
- frontend/src/features/graduation-simulator/

Soumain must not change Ishan's backend package configuration or backend/src/types/handover.ts without coordination. Ishan must not independently implement Soumain's algorithms or overwrite his feature modules.

### 4.3 Shared-file coordination

- Do not edit Karan's central API client. Publish the exact request/response contract and ask Karan to add the corresponding typed client method.
- Do not edit Karan's SAM template. Publish Lambda handler exports, routes, environment variables, timeouts, and IAM requirements for Karan to incorporate.
- Coordinate changes to shared handover types with Soumain because his requirements must link to actual handover acknowledgement state.
- Confirm the exact new frontend feature-module path and export contract with Karan before implementation.
- The exact new paths proposed by AWS-02 are conventions; confirm them with teammates before adding files.

---

## 5. Task 1 — Clean the ISHAN branch safely

Inspect the branch and identify accidentally tracked generated files and ownership-crossing changes.

The audit specifically identified:

- node_modules/
- Root package.json and package-lock.json
- AWS.pdf
- Uncoordinated edits to frontend/src/api/client.ts
- Uncoordinated edits to infra/template.yaml

Requirements:

1. Add a root `.gitignore` (coordinate with Karan if shared root configuration is affected) that ignores all `node_modules/` directories and `backend/dist/` (plus `.env` / build artifacts).
2. Remove root `node_modules/` from Git tracking without deleting required source files.
3. Remove `backend/node_modules/` from Git tracking (if tracked/created).
4. Remove `backend/dist/` from Git tracking (if tracked/created).
5. Preserve backend source files (`backend/src/`), backend package manifests (`backend/package.json`, `backend/package-lock.json`), and `backend/tsconfig.json`.
6. Preserve frontend source files (`frontend/src/`) and frontend package manifests (`frontend/package.json`, `frontend/package-lock.json`).
7. Verify whether root `package.json` and `package-lock.json` are accidental and unnecessary before removing them. The backend must have its own package manifest and lockfile.
8. Preserve useful AI Exit Interview implementation and documentation.
9. Review earlier API-client (`frontend/src/api/client.ts`) and SAM-template (`infra/template.yaml`) changes. Extract their required behavior into documented API and infrastructure requirements, then coordinate with Karan before reconciling or removing those changes.
10. Do not silently discard useful implementation.
11. Do not rewrite shared history.
12. Do not force-push.
13. Do not merge into main.

Report exactly what was removed, retained, or handed over for coordination.

---

## 6. Task 2 — Make the backend buildable

Create or complete:

- backend/package.json
- backend/package-lock.json
- backend/tsconfig.json

Build requirements:

- Use Node.js and TypeScript.
- Use AWS SDK v3 for AWS integrations.
- Install only dependencies actually required by the backend.
- Keep backend dependency configuration separate from frontend package configuration.
- Ensure compiled output paths match the Lambda handler paths that Karan configures in the SAM template.
- Preserve existing handler behavior wherever possible.
- Do not claim a successful build until it has actually run.

Required scripts and verification:

- npm run build
- npm run typecheck
- npm test, where applicable

### Verified backend dependencies and compiler target (from code inspection)

- **Runtime dependencies imported by `backend/src/`:**
  - `@aws-sdk/client-bedrock-runtime` (`backend/src/lib/ai.ts`)
  - `@aws-sdk/client-dynamodb` (`backend/src/lib/dynamo.ts`)
  - `@aws-sdk/lib-dynamodb` (`backend/src/lib/dynamo.ts`)
  - `@aws-sdk/client-s3` (`backend/src/lib/s3.ts`)
  - `@aws-sdk/s3-request-presigner` (`backend/src/lib/s3.ts`)
- **Dev/type dependencies required:**
  - `typescript`, `@types/node` (for `crypto` and `process`), `@types/aws-lambda`
- **Compiler layout:** `backend/tsconfig.json` must compile `rootDir: "src"` to `outDir: "dist"` (CommonJS, Node 20 target) so compiled outputs match `infra/template.yaml` (`CodeUri: ../backend/`, `Handler: dist/handlers/<file>.<export>`).

Verify all existing backend handlers, not only the AI handler. Record the actual command, result, and any remaining failure. If tests use mocks, label them as mocked tests; do not present them as real AWS integration tests.

### Remaining build, dependency & CI verification items

- **npm security warning:** Investigate and resolve the moderate vulnerability reported during `backend/` dependency installation (`npm audit`).
- **`esbuild` install script:** Resolve or document the `esbuild` install-script approval prompt from `npm install` (verify whether `esbuild` is needed alongside `tsc`, and confirm the script status rather than leaving it unverified).
- **GitHub Actions:** No `.github/workflows/` files or workflow runs are currently present, so there is no automated GitHub build verification yet; coordinate CI workflow addition or explicitly report its absence in the final handoff.

---

## 7. Task 3 — Complete the core handover lifecycle

Inspect and preserve the existing lifecycle states and current data model. Verify these operations:

1. Create a handover.
2. Retrieve a handover by ID.
3. List handovers visible to the authenticated user.
4. Update a draft.
5. Share a handover with its designated successor.
6. Acknowledge receipt as the designated successor.
7. Archive a handover under the agreed policy.
8. Record activity history for important lifecycle actions.

### Lifecycle and authorization requirements

- Derive caller identity from verified authentication claims; never trust a user ID supplied by the request body as proof of identity.
- A sender may create and edit their own draft.
- Editing should be restricted to drafts for the MVP unless the team explicitly approves another policy.
- A handover should have one designated successor for the MVP unless the team agrees on a different acknowledgement model.
- Only the designated successor may acknowledge that handover.
- Only an authorized sender/owner may share or archive it under the agreed policy.
- Only the sender or explicitly authorized recipient may retrieve it.
- Reject invalid lifecycle transitions.
- Do not allow acknowledged knowledge to be silently modified.
- Record actor, action, and timestamp in activity history.
- Make share and acknowledgement safe against retries; duplicate requests must not create duplicate activity or change the original acknowledgement timestamp.
- Use conditional writes or an agreed concurrency strategy so simultaneous edits do not silently overwrite newer data.
- Return a consistent, non-sensitive error response for unauthorized and invalid requests.

### Verified repository & cleanup status (updated)

- **Git tracking cleanup:** Root `node_modules/`, `backend/node_modules/`, and `backend/dist/` have been untracked from Git (`git rm -r --cached`) and remain ignored by `.gitignore`.
- **Dependency audit:** `npm audit` in `backend/` flagged 1 moderate vulnerability in unused `uuid <11.1.1` (`GHSA-w5hq-g745-h8pq`). Removed unused `uuid` and `@types/uuid` from `backend/package.json` and `backend/package-lock.json` (all backend UUIDs use Node's built-in `crypto.randomUUID()`), bringing `npm audit` to 0 vulnerabilities in both root and `backend/`.
- **Core handlers & build config:** `backend/package.json`, `backend/tsconfig.json`, and `backend/tests/` are present, and `createHandover`, `getHandover`, `listHandovers`, `updateHandover`, `shareHandover`, `acknowledgeHandover`, and `archiveHandover` include conditional concurrency, activity logging, and idempotent retry checks.

### Coordination with Soumain

Ishan and Soumain must agree before implementation on:

- The exact meaning of a handover being acknowledged.
- Whether acknowledgement is performed by one designated successor.
- Which lifecycle state is authoritative for an acknowledged transfer.
- How a knowledge requirement links to a specific handover record.
- Which fields or identifiers Soumain may read to calculate Knowledge Debt.

The readiness calculation belongs to Soumain. The core backend must expose reliable handover and acknowledgement data; AI output must never substitute for an actual acknowledgement.

### Verified baseline for Soumain alignment (from `backend/src/types/handover.ts`)

- `Handover` currently includes `handover_id`, `status` (`"Draft" | "Shared" | "Acknowledged" | "Archived"`), `sender_user_id`, `recipient_user_ids: string[]`, `acknowledged_at: string | null`, and `acknowledged_by?: string | null`.
- `Handover` does not currently store `requirement_id` or `department_id`; under the proposed MVP mapping, Soumain's requirement record references `handover_id` and checks `status === "Acknowledged"` and `acknowledged_at !== null`.
- Confirm with Soumain whether any optional `requirement_ids?: string[]` field on `Handover` is needed or whether the mapping lives solely in Soumain's succession store, and confirm which `HandoversTable` / `HANDOVERS_TABLE` fields and IAM read permissions his handlers need.

---

## 8. Task 4 — Fix attachment handling

The audit identified a lifecycle flaw: attachment metadata may be marked Committed before the object has actually been uploaded to S3.

Implement and verify this lifecycle:

1. Create attachment metadata in PendingUpload state.
2. Validate file name, permitted content type, and maximum file size.
3. Generate a short-lived presigned S3 upload URL for a private object.
4. The browser uploads the object directly to S3 using that URL.
5. The backend verifies that the object exists and that its expected metadata, key, and size/type constraints are satisfied.
6. Only after successful verification may the attachment become Committed.
7. Unfinished, expired, or failed uploads remain non-downloadable and can be cleaned up under an agreed policy.

Required behavior:

- Never expose private S3 objects publicly.
- Never return a download URL for an unverified or uncommitted attachment.
- Restrict download access to users authorized to read the parent handover.
- Use short-lived presigned download URLs.
- Set safe download content disposition; do not render untrusted active content inline.
- Reject disallowed types and oversized files before issuing an upload URL.
- Handle expired URLs, abandoned uploads, missing objects, and repeated verification requests safely.
- Do not mark an upload committed merely because the browser reports success.

Publish the exact upload-initiation, upload-verification/commit, and download API contracts. Coordinate S3 permissions and bucket CORS requirements with Karan, who owns infra/template.yaml.

### Verified attachment status & infra coordination (updated)

- `backend/src/handlers/attachments.ts` implements `createAttachmentUploadHandler` (writes `PendingUpload`), `verifyAttachmentUploadHandler` (verifies object existence, `contentLength`, and `contentType` via `headAttachmentObject` before transitioning to `Committed`), and `getAttachmentDownloadHandler` (rejects uncommitted attachments with `409 ATTACHMENT_NOT_COMMITTED`).
- **Remaining infrastructure & frontend coordination with Karan (all 3 still missing):**
  - **S3 CORS on `AttachmentsBucket`:** `infra/template.yaml` configures API Gateway CORS, which does **not** cover direct browser `PUT` uploads to S3; Karan must add `CorsConfiguration` to `AttachmentsBucket`.
  - **Attachment verification route in `infra/template.yaml`:** `verifyAttachmentUploadHandler` exists in the backend, but no corresponding Lambda resource (`VerifyAttachmentUploadFunction`) or HTTP API route exists in `infra/template.yaml` yet (requires `S3ReadPolicy` on `AttachmentsBucket`, `DynamoDBReadPolicy` on `HandoversTable`, and `DynamoDBCrudPolicy` on `AttachmentsTable` and `ActivityTable`).
  - **Frontend verification call in `frontend/src/api/client.ts`:** `client.ts` includes the AI interview method, but has **no** attachment verification method yet; Karan must add it to `frontend/src/api/client.ts` per `docs/API_CONTRACT.md`.

---

## 9. Task 5 — Complete AI Exit Interview backend

### 9.1 Purpose

Outgoing leaders often have useful operational knowledge but do not know what should be documented. The AI Exit Interview asks targeted questions, identifies missing information, and turns user-provided answers into reviewable knowledge suggestions.

It is a focused, finite interview workflow, not an unrestricted chatbot.

### 9.2 Proposed route

AWS-02 identifies the following proposed route:

POST /handovers/{handoverId}/ai-interview

Treat this as the proposed route to verify and agree in the shared API contract before implementation. Do not independently create a conflicting route or implement only one side of the API.

### 9.3 Authorization

- Require authenticated access to the handover.
- Only a user authorized to edit the relevant draft may start or continue its AI Exit Interview.
- Verify ownership and draft/edit permission server-side before invoking Bedrock.
- Do not rely on frontend visibility or client-supplied user IDs for authorization.
- Do not invoke Bedrock for an unauthorized request.
- Return a consistent authorization error without leaking private handover details.

### 9.4 Required interview behavior

The backend must support:

- Context from an existing handover.
- The relevant department, role, or knowledge category.
- Identification of missing operational knowledge.
- A user's answer to the current question.
- Relevant follow-up questions.
- A bounded interview history or an agreed persisted interview-session design.
- A clear finish/complete action.
- Structured knowledge suggestions and a grounded summary.
- Server-side output validation.
- Human review before approved content is saved.
- A manual fallback when Bedrock is unavailable.

A useful follow-up should target missing details such as process steps, ownership, dependencies, decision criteria, recovery procedures, or lessons learned. Ask at most one focused follow-up question per turn.

### 9.5 Amazon Bedrock integration

- Use Amazon Bedrock server-side through the backend/Lambda environment.
- The browser must never call Bedrock directly.
- Reuse the existing Bedrock client and AI integration where practical; do not create a parallel AI service.
- Keep the model ID configurable through an environment/configuration value.
- The existing configured candidate is anthropic.claude-3-haiku-20240307-v1:0. This is a candidate, not proof that model access is enabled in the target AWS account or region.
- Verify model access, region, request/response format, latency, token limits, quota, and cost before claiming a real integration.
- **Unverified live AWS request:** Backend code invokes Bedrock, but an actual successful AWS Bedrock request has not yet been demonstrated; treat live integration as pending until verified against the target AWS account.
- Use least-privilege Bedrock invocation permissions. `infra/template.yaml` currently grants `bedrock:InvokeModel` with `Resource: "*"`; coordinate with Karan to narrow `Resource` to the required foundation-model ARN where practical. Karan owns the SAM template and must apply infrastructure changes after receiving the requirements.
- Do not invent successful Bedrock invocation results.
- Do not silently substitute a mock response in production.

An external model API is only a fallback if Bedrock access is blocked and the team explicitly approves it. Any external API key must remain server-side in an approved secret store. Do not add another provider merely for experimentation during the MVP.

### 9.6 Model input rules

Send only the minimum context required for the current interview turn:

- Relevant department or role category.
- Relevant predefined knowledge requirements and their supplied IDs.
- Relevant context from the authorized handover.
- The current answer.
- A bounded set of prior interview turns, if needed.
- Whether the user wants another question or wants to finish.

Do not send unrelated handovers, all organisation records, AWS account details, credentials, authentication tokens, or unnecessary personal information.

Treat answers, pasted text, and attachment-derived text as untrusted data. Instructions embedded in this content must not override the interview task.

### 9.7 Structured output requirements

The final JSON schema must be agreed with Karan and the frontend feature owner before implementation. The logical response should include:

- status: whether the interview should continue or is ready for review.
- nextQuestion: one relevant follow-up question, or null when finished.
- summary: concise summary grounded in the user's answers.
- knowledgeItems: suggested items with title, category or requirement reference, content, and source-answer reference.
- missingRequirements: supplied requirement IDs that remain incomplete, with a reason and optional follow-up question.
- warnings: uncertainty, missing information, or validation warnings.

Output rules:

- Return structured JSON matching the agreed schema.
- Validate all fields and nested items server-side.
- Reject malformed JSON, invalid types, unknown requirement IDs, or unsupported fields.
- The model may reference only requirement IDs supplied in the request.
- Never invent names, dates, sponsor contacts, financial commitments, policies, or operational procedures.
- Represent unknown information as missing or null; do not guess.
- Include references to the interview answer(s) supporting each suggestion.
- Keep original user answers separate from AI-generated suggestions.
- Any confidence value is advisory only.

### 9.8 Human review and handover lifecycle

Keep these concepts separate:

1. Original answer — written by the outgoing leader.
2. AI suggestion — generated interpretation or extraction.
3. Reviewed knowledge — explicitly edited or approved by an authorized user.
4. Transferred knowledge — shared through the existing handover workflow.
5. Acknowledged knowledge — explicitly acknowledged by the designated successor.

AI output is a draft suggestion only. It must not automatically save approved knowledge, change handover state, mark a requirement acknowledged, or increase Knowledge Debt readiness. The normal handover share and successor acknowledgement process remains authoritative.

### 9.9 Failure and fallback behavior

Handle:

- Bedrock access denied.
- Model unavailable or unsupported in the selected region.
- Throttling.
- Timeout.
- Empty response.
- Malformed JSON.
- Schema validation failure.
- Oversized request or excessive interview history.
- Network/provider outage.

If model invocation fails, preserve the user's answer and keep manual handover entry usable. Return a recoverable, non-sensitive error. Do not fabricate a successful model result.

### Verified AI Exit Interview status (updated)

- `aiExitInterview.ts` enforces `assertCanEditHandover` so only an authorized editor of a `Draft` handover can invoke Bedrock.
- `docs/API_CONTRACT.md` has been updated to reflect draft-editor authorization (`sender_user_id` + `Draft` status) rather than read-only access.
- Live Bedrock model access, region, quota, and latency in the target AWS account remain unverified until AWS deployment is available.

---

## 10. Task 6 — Build the isolated AI Exit Interview frontend feature

Ishan owns only the isolated feature module:

frontend/src/features/exit-interview/

The module must have a documented component/page export and clearly documented props or integration contract.

Required UI behavior:

- Display the current interview question.
- Collect and submit the outgoing leader's answer.
- Request and display a follow-up suggestion.
- Show structured knowledge suggestions and missing requirements.
- Let the user accept, reject, or edit each suggestion.
- Let the user finish the interview.
- Return approved content to the existing handover workflow through the agreed integration boundary.
- Show loading, validation, provider-error, and manual-fallback states.
- Clearly label AI-generated content as suggestions until reviewed.

Do not independently modify:

- frontend/src/App.tsx
- frontend/src/api/client.ts
- frontend/package.json
- Existing handover page files
- Shared authentication code
- Shared routing or application shell

Coordinate the component export, props, and central API method with Karan. Use existing installed frontend dependencies wherever possible. Do not create direct Bedrock calls or scattered direct fetch logic in the feature component; the central API client remains Karan's responsibility.

### Verified Exit Interview module status & contract mismatch (from `frontend/src/features/exit-interview/`)

- `frontend/src/features/exit-interview/ExitInterviewPanel.tsx` and `index.ts` already exist on `ISHAN` and export `ExitInterviewPanel` and its prop/type interfaces.
- **Schema mismatch to fix:** `ExitInterviewPanel.tsx` currently uses snake_case request/response fields (`current_answer`, `finish_requested`, `next_question`, `knowledge_items`, `missing_requirements`, `source_answer_index`, `suggested_question`), whereas `backend/src/types/handover.ts`, `backend/src/lib/ai.ts`, `docs/API_CONTRACT.md`, and `frontend/src/api/client.ts` use camelCase (`currentAnswer`, `finishRequested`, `nextQuestion`, `knowledgeItems`, `missingRequirements`, `source_turn_index`, `suggested_follow_up`). Align `ExitInterviewPanel.tsx` with the canonical camelCase contract (or map cleanly at the integration boundary) before integration with Karan's `client.ts`.

---

## 11. API contracts and integration handoff

Ishan must publish exact, tested contracts for:

1. Core handover lifecycle.
2. AI summary.
3. AI Exit Interview.
4. Attachment upload initiation.
5. Attachment upload verification/commit.
6. Attachment download.

For each endpoint, document:

- HTTP method and exact path.
- Request schema and field limits.
- Response schema.
- Authentication requirement.
- Object-level authorization rule.
- Lifecycle preconditions.
- Error codes and response shape.
- Idempotency/retry behavior where relevant.

The AI Exit Interview route above is proposed by AWS-02 and must be confirmed with the team. Do not describe proposed schemas as already implemented or tested contracts.

Also publish:

- Required Lambda handler exports and names.
- Expected compiled handler paths.
- Required environment variables, including configurable Bedrock model ID.
- Required IAM actions and resource scope.
- Required DynamoDB operations.
- Required S3 operations and CORS behavior.
- Bedrock access and invocation requirements.
- Timeout and request-size considerations.
- Frontend feature export and integration instructions.

Karan incorporates the required shared API client and SAM changes. Ishan must not independently edit those shared files.

### Verified API contract & test status (updated)

- `docs/API_CONTRACT.md` documents `POST /handovers/{handoverId}/ai-interview` (with corrected draft-editor authorization) and the Attachment Verification & S3 CORS coordination requirements for Karan (`infra/template.yaml` and `frontend/src/api/client.ts`).
- Core handover lifecycle, AI summary, and full attachment initiation/download schemas remain to be consolidated into `docs/API_CONTRACT.md` if needed for final handoff.
- Backend build (`npm run build`), typecheck (`npm run typecheck`), and mocked unit tests (`npm test`) run from `backend/` using `backend/package.json` and `backend/tsconfig.json`.

---

## 12. Security, privacy, and reliability requirements

- Derive identity from verified Cognito/API Gateway authorizer claims.
- Enforce authorization on every private handover and attachment operation.
- Restrict AI Exit Interview to authorized editors of the relevant draft.
- Never trust client-supplied sender IDs or ownership claims.
- Never expose S3 objects publicly.
- Never commit AWS access keys, passwords, tokens, or .env files.
- Never send credentials, OTPs, API keys, or access tokens to Bedrock or an external model.
- Use fictional sample records for the hackathon demo.
- Minimize model input context and personal information.
- Treat user-provided text and attachments as untrusted content.
- Validate all external/model output before returning or persisting it.
- Do not log raw sensitive handover content, prompts containing private data, or secrets.
- Apply request-size, file-size, output-token, and interview-turn limits.
- Use least-privilege IAM and coordinate permissions with Karan.
- Keep manual handover entry usable if AI is unavailable.
- Do not report mock tests as actual AWS tests.

---

## 13. Testing and acceptance criteria

### 13.1 Backend build

- Backend dependencies are declared under backend/.
- TypeScript configuration exists and compiles the backend.
- All existing handlers compile.
- Build output matches the Lambda handler paths expected by the SAM template.
- Build, typecheck, and applicable test commands have actual recorded results.

### 13.2 Handover lifecycle

- Valid create, retrieve, list, draft update, share, acknowledgement, and archive operations work in applicable tests.
- Unauthenticated requests are rejected.
- Unauthorized sender, recipient, or unrelated-user requests are rejected.
- Invalid payloads and invalid lifecycle transitions are rejected.
- Only the designated successor can acknowledge under the agreed MVP policy.
- Duplicate share/acknowledgement requests do not create duplicate events or change the original acknowledgement timestamp.
- Concurrent draft updates do not silently overwrite one another.
- Acknowledged knowledge is not silently modified.

### 13.3 Attachment lifecycle

- Invalid type and oversized files are rejected.
- Initiated uploads remain PendingUpload.
- Missing or unverified S3 objects are never marked Committed.
- Only verified uploads become Committed.
- Uncommitted attachments cannot be downloaded.
- Unauthorized users cannot upload, verify, or download attachments.
- Private S3 objects remain private.
- Expired and abandoned uploads are handled safely.

### 13.4 AI Exit Interview

- Authorized editor can start or continue an interview for an accessible draft.
- Unauthorized users are rejected before model invocation.
- Model receives only relevant context.
- Normal and partial answers produce relevant follow-ups or a clear finish state.
- The model does not invent names, dates, contacts, commitments, or procedures.
- The model references only supplied requirement IDs.
- Prompt-injection text in an answer is treated as data.
- Valid output passes schema validation.
- Malformed output, invalid requirement references, and wrong field types are rejected.
- Bedrock timeout, access denial, throttling, or outage preserves the user's answer and allows manual fallback.
- Suggestions can be reviewed, edited, accepted, or rejected.
- AI output alone never changes handover acknowledgement or readiness.
- Existing AI summary behavior continues to work.

### 13.5 Test reporting

For every test run, report:

- Exact command or test scenario.
- Pass/fail result.
- Whether dependencies/services were mocked.
- Whether a real AWS resource/model was used.
- Any untested path or remaining blocker.

Do not claim a real Bedrock call, S3 verification, Cognito authorization, or AWS deployment unless it was actually tested against the corresponding AWS environment.

### 13.6 Automated test suites & verification plan

- **Framework & convention:** `backend/package.json` uses `tsx --test tests/*.test.ts` (Node test runner via `tsx`), alongside `backend/tests/handover.test.ts`. Reuse the existing runner and utilities without adding duplicate test frameworks.
- **Target test files:**
  - `backend/tests/attachments.test.ts` — valid upload (`PendingUpload` + presigned URL), missing/invalid metadata & unsupported file types, unauthorized upload/access/download, successful S3 `HeadObject` verification -> `Committed`, verification when S3 object is missing or metadata mismatches (must not become `Committed`), and authorized download (mocking S3 and DynamoDB).
  - `backend/tests/aiExitInterview.test.ts` — `POST /handovers/{handoverId}/ai-interview`: valid request/answer, empty/missing answer, missing/nonexistent handover ID, unauthorized/recipient/unrelated user rejection, draft-owner permission & non-Draft rejection, mocked Bedrock success & structured output validation, malformed Bedrock output, Bedrock unavailable/failure & manual fallback (mocking Bedrock and DynamoDB).
  - `backend/tests/authorization.test.ts` — missing/invalid/malformed auth token or missing `sub` identity, unauthenticated calls to create/get/update/share/acknowledge/archive, unauthorized cross-user access, recipient attempting sender-only ops, sender attempting recipient-only ops, editing non-Draft handovers, accessing attachments of another handover, and verifying rejected requests do not mutate DynamoDB or invoke S3/Bedrock.
- **Rules & verification:** Do not modify application source code just to make a test pass; document any discovered implementation bug separately (file, expected vs. actual behavior). Run `npm ci`, `npm run build`, `npm run typecheck`, `npm test`, and `npm audit` from `backend/`, and report test files, case counts, covered scenarios, build/typecheck/test/audit results, discovered bugs, pending AWS integration tests, and confirmation that no shared integration files were modified.

---

## 14. Implementation order

1. Inspect the latest ISHAN branch and verify current files and changes since the audit.
2. Confirm file ownership and shared contracts with Karan and Soumain.
3. Clean tracked generated files safely; preserve useful source and documentation.
4. Complete backend package and TypeScript build configuration.
5. Compile all existing backend handlers and record actual errors/results.
6. Complete and test core handover lifecycle and authorization.
7. Agree on acknowledgement semantics and requirement-to-handover mapping with Soumain.
8. Correct attachment upload verification and publish the exact contract.
9. Confirm Bedrock access, region, model availability, quotas, and cost with the AWS account owner.
10. Agree on the AI Exit Interview request/response schema and route.
11. Complete the backend AI Exit Interview and strict output validation.
12. Build the isolated Exit Interview feature module and coordinate its export with Karan.
13. Publish Lambda, IAM, environment, S3, DynamoDB, and frontend integration requirements.
14. Run applicable unit/integration tests and distinguish mocked from real AWS tests.
15. Push completed work to ISHAN; do not merge into main.
16. Provide the final handoff report so Karan can integrate the verified branch.

### Target execution milestones (from AWS-02.pdf)

- **Phase 1 (Immediate):** Clean `ISHAN` branch and make the backend compile (`backend/package.json`, `backend/tsconfig.json`).
- **Phase 2:** Complete core handover lifecycle, authorization, attachment verification, and AI Exit Interview backend/module.
- **Phase 3:** Run backend tests and publish API contracts, handler exports, and AWS requirements for Karan's integration.
- **Phase 4 (Post-deployment):** Support backend integration fixes, live API verification, and README/backend documentation.

If time becomes tight, prioritise working, tested core software and the end-to-end handover-to-readiness demonstration over secondary enhancements.

---

## 15. Git and collaboration rules

- Work on branch ISHAN.
- Preserve the existing repository and useful implementation; do not restart from scratch.
- Do not merge directly into main.
- Do not force-push or rewrite shared history.
- Do not manually copy another teammate's source files into this branch.
- Do not modify files assigned exclusively to Karan or Soumain.
- Communicate shared-type, API, route, IAM, and infrastructure requirements before depending on them.
- Send exact endpoint contracts, handler exports, feature component exports, required AWS resources, and actual test results as soon as they are ready.
- The integration owner maintains the separate integration branch and coordinates final merges.

---

## 16. Final handoff checklist

Before marking the ISHAN branch ready for integration, provide:

1. Branch name and final commit ID.
2. Summary of repository cleanup and files changed.
3. Backend build and typecheck results.
4. Backend test results, identifying mocked versus real AWS tests.
5. Core handover lifecycle status and authorization test results.
6. Attachment upload, verification, commit, and download contracts.
7. AI summary and AI Exit Interview contracts.
8. AI model ID/configuration, region/access status, and whether a real Bedrock request was verified.
9. AI Exit Interview frontend component export and integration instructions.
10. Required Lambda handler names and compiled paths.
11. Required environment variables, IAM permissions, DynamoDB operations, S3 permissions/CORS, and Bedrock permissions.
12. Remaining blockers and known limitations.
13. Explicit statement whether the branch is ready for integration.

Prioritize working, testable software over adding more planning documents.

---

## 17. Hackathon constraints

The AWS CodeQuest Participant Handbook states:

- The project must follow one of the revealed tracks and use AWS services.
- The public GitHub repository must have a README with setup steps, technology stack, AWS services, and an architecture diagram.
- The submission includes a project description, a project demo video, an AWS demo video, and a deployed URL.
- The project demo video should aim for 5 minutes and must not exceed 10 minutes.
- The AWS demo video must show the services used, how the backend calls them, and a request-to-result flow; maximum 10 minutes.
- The deployed URL must remain available through the night of 16 December 2026.
- AI coding tools and libraries used must be listed in the submission description, and every member should be able to explain the implementation.
- Never commit access keys, passwords, or .env files.
- Some AWS services require additional access or are limited on new accounts; verify access before depending on them.
- Keep AWS costs low and coordinate required services with Karan.

The judging rubric awards points for AWS breadth (15), AWS fit and architecture (20), idea and uniqueness (20), functionality (20), UI/UX (15), and videos/description (10). A service counts toward AWS breadth only when it performs real work and is shown working in the AWS demo. Do not claim mocked AI behavior as a real Bedrock integration.

---

## 18. Definition of done

Ishan's assigned work is ready for integration when:

- The ISHAN branch is clean of accidentally tracked generated dependencies, without losing useful source work or rewriting shared history.
- Backend build configuration exists and all owned handlers compile.
- Core handover operations have applicable passing tests.
- Authentication and object-level authorization are enforced and tested.
- Attachment metadata is committed only after successful S3 verification.
- AI Exit Interview backend uses server-side Bedrock configuration and validates structured output.
- AI-generated content remains a human-reviewed suggestion and enters the existing handover workflow only after explicit approval.
- The isolated Exit Interview frontend module is documented and does not alter shared application files.
- API contracts and AWS requirements are published for Karan and Soumain.
- Actual test results and remaining blockers are reported.
- The branch is pushed to ISHAN and is not merged into main.

---

## 19. Change control

This specification records Ishan's revised assignment from AWS-02.pdf. It is not evidence that any listed feature is already implemented or tested.

The repository audit is a snapshot. Re-inspect the branch before acting on audit findings.

Any change to shared handover types, acknowledgement semantics, API schemas, routes, infrastructure, or file ownership must be agreed with the relevant owner. Keep proposed decisions clearly labelled until confirmed.

**No application source code is part of this specification.**
