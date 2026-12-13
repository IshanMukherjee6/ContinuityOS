# Handover Vault — Product & Technical Specification

> Historical design brief. For the integrated feature set and current runtime, see the
> [ContinuityOS README](README.md). Follow the [deployment runbook](docs/F08_DEPLOYMENT.md)
> for packaging and AWS setup. The proposed acceptance criteria below do not establish deployment status.

**Status:** Initial specification for the hackathon MVP  
**Repository:** `IshanMukherjee6/AWS`  
**Scope:** Specification and implementation blueprint only. This document defines target file paths, function signatures, and edge cases without writing source code.

> **Important scope note:** The available project context identifies the product as “Handover Vault” and establishes that the team is building for AWS Code Quest. It does not contain a detailed problem statement, confirmed user research, or a list of existing implementation bugs. The product definition below is therefore an explicit MVP interpretation: a secure workspace for capturing, organizing, and transferring operational knowledge from one person/team to another. Items marked **TBD** must be confirmed by the team rather than treated as established facts.

---

## 1. Product overview

Handover Vault is a secure, centralized place to prepare, store, and transfer handover information when responsibility for a task, project, role, or operation moves from one person/team to another.

The product should reduce information loss caused by scattered notes, undocumented processes, missing context, unclear ownership, and incomplete handovers. The receiving person should be able to understand what is happening, what has already been done, what remains, what is blocked, and where supporting material lives.

### Product promise

**A handover should be complete, understandable, traceable, and actionable—not just a collection of files or chat messages.**

### Primary outcome

A sender can create and share a structured handover; a recipient can review it, identify gaps, acknowledge receipt, and continue the work with minimal back-and-forth.

---

## 2. Problem statement

When work changes hands, important context is often spread across documents, messages, personal notes, and people's memory. This can lead to:

- Missing task status, deadlines, decisions, or dependencies.
- Important files and links being difficult to find.
- Unclear responsibility for pending work.
- Repeated explanations and avoidable follow-up questions.
- No consistent way to verify that the receiver reviewed the handover.
- No clear history of edits, transfer, or acknowledgement.

**Validation required:** The team must confirm which of these pain points are the actual target problem and identify the primary setting (for example, project teams, employee/role transitions, operations, or another domain). Do not broaden the MVP to every possible handover scenario.

---

## 3. Users and roles

### 3.1 Sender / outgoing owner
- Creates a handover.
- Adds context, tasks, deadlines, blockers, decisions, and supporting links/files.
- Selects the intended recipient.
- Reviews the handover before sharing.
- Can update it while it remains editable.

### 3.2 Recipient / incoming owner
- Opens a handover shared with them.
- Reviews the summary, details, tasks, and attachments.
- Flags missing or unclear information.
- Acknowledges receipt when ready.
- Uses the handover as the starting point for continued work.

### 3.3 Workspace administrator (optional for MVP)
- Manages workspace membership and access.
- Can help revoke access when a member leaves.
- Does not automatically gain access to private handover content unless the product's access policy explicitly grants it.

---

## 4. MVP scope

### P0 — Must work end to end

1. **Authentication**
   - Users can sign in and sign out.
   - Every handover is associated with an authenticated owner.
   - Users can only access handovers permitted by the authorization rules.

2. **Create a handover**
   - Title and short description.
   - Sender and intended recipient.
   - Category or context label (keep the initial set small and configurable).
   - Current status and priority.
   - Relevant dates, if applicable.

3. **Structured handover content**
   - Current situation / background.
   - Work completed.
   - Pending tasks, each with description, status, and optional due date.
   - Blockers, risks, and dependencies.
   - Important decisions and relevant context.
   - Links and attached reference files.

4. **Save and edit**
   - A sender can save a draft and return to it.
   - A sender can edit a draft before sharing.
   - Required fields and validation are clear.

5. **Share / transfer**
   - Sender can share with a specific recipient.
   - Access is granted only to the intended user(s).
   - Shared handovers become visible in the recipient's inbox/list.
   - The system records who shared it and when.

6. **Recipient review**
   - Recipient can view the handover and its supporting material.
   - Recipient can mark it reviewed / acknowledge receipt.
   - Acknowledgement records the recipient and timestamp.
   - Acknowledgement means receipt/review, not necessarily agreement with every statement.

7. **Status and history**
   - Clear lifecycle state: Draft → Shared → Acknowledged (with a separate Archived state if time permits).
   - Show created/updated/shared/acknowledged timestamps.
   - Preserve a minimal activity history for key events.

### P1 — Only after P0 is stable

- AI-generated handover summary from the supplied content.
- AI-assisted extraction of tasks, blockers, dates, and key points.
- Completeness suggestions (for example, “pending tasks have no owner”).
- Search and filtering across a user's authorized handovers.
- Email notification on share or reminder, if delivery can be demonstrated reliably.

### Explicitly out of scope for the first demo

- Public or anonymous handover links.
- Complex organization hierarchy and enterprise role management.
- Real-time collaborative editing.
- Full project-management functionality.
- Automatic execution of tasks or changes to external systems.
- Storing passwords, API keys, access tokens, or other secrets as handover content.
- AI making authoritative decisions, assigning responsibility, or sharing content without user confirmation.

---

## 5. Core user journeys

### Journey A — Sender creates and shares a handover

1. Sender signs in.
2. Sender opens the create-handover flow.
3. Sender enters the title, recipient, background, completed work, pending tasks, blockers, decisions, and references.
4. The application validates required fields and displays missing information.
5. Sender saves the handover as a draft.
6. Sender reviews the final view and chooses **Share**.
7. The backend verifies sender permission and recipient identity.
8. The handover becomes visible to the recipient.
9. The application records the share event and timestamp.

**Acceptance criteria**
- A valid handover can be created and retrieved after refresh.
- A draft is not visible to an unauthorized recipient.
- Sharing grants access only to the selected recipient(s).
- The sender can see that the handover was shared.

### Journey B — Recipient reviews and acknowledges

1. Recipient signs in.
2. Recipient sees the handover in an incoming/shared list.
3. Recipient opens it and reviews all sections and references.
4. Recipient can identify pending tasks and blockers without needing to infer them from a long free-text note.
5. Recipient selects **Acknowledge receipt**.
6. The backend verifies recipient access and records the acknowledgement.
7. Sender can see the acknowledgement state and timestamp.

**Acceptance criteria**
- Only an authorized recipient can acknowledge.
- Duplicate acknowledgement requests do not create contradictory states.
- The sender sees the updated state after refresh.
- The acknowledgement is auditable.

### Journey C — AI assistance (P1)

1. User requests an AI summary or extraction.
2. Backend retrieves only the content the user is authorized to access.
3. Backend sends the minimum necessary content to the configured model provider.
4. Model returns structured output (summary, tasks, blockers, dates, open questions).
5. Backend validates the response against a schema.
6. UI presents the result as a suggestion.
7. User edits or accepts it; no AI output is saved as authoritative without user confirmation.

**Acceptance criteria**
- AI failure does not block manual handover creation or review.
- Invalid or malformed model output is handled safely.
- AI output is visibly labelled as generated and reviewable.
- The system does not invent missing facts; unknown values remain unknown.
- Sensitive content is not sent to an external model unless the user-facing policy and team decision explicitly permit it.

---

## 6. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Authenticate users before accessing private handovers. | P0 |
| FR-02 | Create, save, retrieve, and edit a draft handover. | P0 |
| FR-03 | Capture structured sections for context, completed work, pending tasks, blockers, decisions, and references. | P0 |
| FR-04 | Share a handover with a selected recipient. | P0 |
| FR-05 | Enforce sender/recipient authorization on every read and write. | P0 |
| FR-06 | Show incoming and outgoing handover lists. | P0 |
| FR-07 | Allow an authorized recipient to acknowledge receipt. | P0 |
| FR-08 | Record key lifecycle events and timestamps. | P0 |
| FR-09 | Upload and securely retrieve supporting files. | P0 if attachments are in demo scope; otherwise P1 |
| FR-10 | Generate an AI summary and structured extraction. | P1 |
| FR-11 | Suggest missing information or incomplete sections. | P1 |
| FR-12 | Search and filter authorized handovers. | P1 |
| FR-13 | Notify recipient when a handover is shared. | P1 |

---

## 7. Non-functional requirements

### Security and privacy
- Use authenticated identity; never trust a user ID supplied by the client without checking it against the authenticated identity.
- Enforce least-privilege access at the backend for every handover and file operation.
- A recipient must not be able to enumerate or retrieve another user's handovers by changing an identifier.
- Use HTTPS for all network traffic.
- Store secrets in AWS Secrets Manager or Parameter Store; never commit credentials, tokens, `.env` files, or AWS keys to Git.
- Use IAM roles for AWS service-to-service access; do not embed long-lived AWS credentials in frontend code.
- Validate file type and size; do not serve uploaded files publicly by default.
- Keep an audit trail for share, acknowledgement, and important changes.
- Define data retention and deletion behavior before production use.
- Do not use the application as a password or credential vault.

### Reliability and usability
- The core manual workflow must work if the AI provider is unavailable.
- Show clear loading, empty, success, and error states.
- Prevent accidental duplicate submissions where possible.
- Make the main flow usable on a phone as well as desktop.
- Validate inputs on both client and server.
- Use timestamps consistently and display them in the user's local timezone where possible.

### Cost constraints
- Prefer managed, low-operations AWS services suitable for a short hackathon build.
- Avoid services that create unnecessary fixed or idle costs.
- Set an AWS budget alert and monitor usage.
- Keep deployed resources running through the judging/check period, then clean up resources that are no longer needed.

---

## 8. Proposed AWS architecture

This is a recommended MVP architecture, not a claim that these services are already configured.

| Layer | Proposed service | Responsibility |
|---|---|---|
| Web hosting | AWS Amplify Hosting (or S3 + CloudFront) | Host the frontend. |
| Authentication | Amazon Cognito | User sign-in and identity tokens. |
| API | Amazon API Gateway | HTTPS endpoints for application operations. |
| Compute | AWS Lambda | Validate requests, enforce permissions, implement business logic. |
| Structured data | Amazon DynamoDB | Users/profile references, handover metadata, tasks, status, sharing and acknowledgement records. |
| File storage | Amazon S3 | Private supporting documents and attachments. |
| AI (P1) | Amazon Bedrock, if model access is available | Summarization and structured extraction. |
| Notifications (P1) | Amazon SES or SNS | Notify recipients of shared handovers. |
| Observability | Amazon CloudWatch | Lambda/API logs, errors, and basic monitoring. |
| Secrets/configuration | AWS Secrets Manager or Parameter Store | Store provider keys and sensitive configuration where needed. |

### Request flow

1. Browser loads the frontend from Amplify Hosting or S3/CloudFront.
2. User authenticates through Cognito.
3. Frontend sends the access token with an API request.
4. API Gateway routes the request to Lambda.
5. Lambda validates the identity and checks access to the requested handover.
6. Lambda reads/writes DynamoDB records and, when required, creates controlled S3 upload/download access.
7. For an AI request, Lambda calls Bedrock (or the explicitly selected external model API) and validates the response before returning it.
8. CloudWatch captures operational logs and errors.

### Architecture rules
- Frontend must never access DynamoDB or privileged S3 operations using embedded AWS credentials.
- Authorization belongs in the backend, not only in hidden UI controls.
- S3 objects must remain private; use short-lived presigned URLs only after authorization.
- AI provider credentials, if an external provider is selected, must remain server-side.
- Do not add a service solely to increase the AWS service count. Every service must perform a real job and be demonstrable.

---

## 9. AI / LLM integration contract

AI is an enhancement, not the source of truth.

### Supported operations
- **Summarize:** Convert a long handover into a concise overview while preserving important details.
- **Extract:** Identify tasks, blockers, dates, dependencies, decisions, and unresolved questions.
- **Completeness check:** Point out potentially missing information based only on the supplied handover.

### Input
- Only the handover fields required for the requested operation.
- No AWS credentials, passwords, access tokens, or unrelated personal data.
- Include a stable handover identifier only if necessary; avoid sending internal identifiers to the model without a reason.

### Output
Use a predictable JSON structure validated by the backend. Conceptually:

- `summary`: string
- `completed_work`: array of strings
- `pending_tasks`: array of objects with `title`, `description`, `due_date` (nullable), and `confidence` (if supported)
- `blockers`: array of strings
- `decisions`: array of strings
- `open_questions`: array of strings
- `missing_information`: array of strings

The exact schema must be finalized before implementation. Treat dates and owners as unknown when they are not present in source content. Do not silently infer them.

### Provider decision
- Preferred AWS-native option for the hackathon: Amazon Bedrock, subject to model availability, permissions, region, and account eligibility.
- An external model API is acceptable only if the team deliberately selects it, verifies access, and keeps its key on the backend.
- Compare candidate models using the same sample handovers for accuracy, structured-output reliability, latency, and cost.
- Keep the provider behind a small backend interface so the application workflow does not depend on provider-specific frontend code.

### Failure behavior
- Timeout, throttling, access denial, malformed JSON, or provider outage must return a recoverable error.
- Preserve the original handover.
- Allow the user to retry or continue manually.
- Never overwrite user-authored content automatically.

---

## 10. Data model (logical)

The following is a logical model; the final DynamoDB key design should follow the actual access patterns.

### User
- `user_id` — stable identity from Cognito subject.
- `display_name`
- `email` — only if needed for identity/notification.
- `created_at`

### Handover
- `handover_id`
- `title`
- `description`
- `sender_user_id`
- `recipient_user_ids`
- `status` — Draft, Shared, Acknowledged, Archived.
- `context`
- `completed_work[]`
- `pending_tasks[]`
- `blockers[]`
- `decisions[]`
- `references[]`
- `created_at`, `updated_at`, `shared_at`
- `acknowledged_at` (nullable)

### Attachment
- `attachment_id`
- `handover_id`
- `s3_object_key`
- `file_name`
- `content_type`
- `size_bytes`
- `uploaded_by`
- `uploaded_at`

### Activity event
- `event_id`
- `handover_id`
- `actor_user_id`
- `event_type`
- `event_timestamp`
- `minimal_event_metadata`

Do not store full duplicate handover documents in the activity log. Do not store secrets in any of these entities.

---

## 11. API contract (logical)

Exact paths and payloads can be finalized during implementation. All private endpoints require authentication.

| Operation | Purpose | Authorization |
|---|---|---|
| Create handover | Create a draft. | Authenticated sender. |
| List handovers | List incoming/outgoing records. | Only records visible to the caller. |
| Get handover | Retrieve one handover and permitted attachments. | Sender or explicitly authorized recipient. |
| Update handover | Edit a draft or permitted shared content under the agreed policy. | Sender; recipient edits only if explicitly supported. |
| Share handover | Transition draft to shared and grant recipient access. | Sender/owner. |
| Acknowledge handover | Record recipient acknowledgement. | Selected recipient only. |
| Archive handover | Archive according to retention policy. | Owner or authorized workspace role. |
| Generate AI summary | Generate suggestions from authorized content. | Authorized viewer/editor. |
| Upload attachment | Store a private file associated with a handover. | Authorized sender/editor. |
| Download attachment | Retrieve a file through a short-lived authorized URL. | Authorized viewer. |

### API behavior
- Return clear validation errors for missing or invalid fields.
- Return 401 for missing/invalid authentication and 403 (or a non-disclosing 404 policy) for unauthorized access.
- Make share and acknowledgement operations safe against retries.
- Do not expose internal stack traces, secrets, or raw provider errors to the client.

---

## 12. UI / UX requirements

### Main screens
1. Sign in.
2. Dashboard with incoming and outgoing handovers.
3. Create/edit handover form.
4. Handover detail / review page.
5. Recipient acknowledgement state.
6. Optional AI suggestions panel.

### UX principles
- The primary action should be obvious: create, continue draft, review, or acknowledge.
- Use distinct visual states for Draft, Shared, Acknowledged, and Archived.
- Separate completed work from pending work and blockers.
- Display the sender, recipient, and important timestamps prominently.
- Make missing required information visible before sharing.
- Confirm irreversible or consequential actions.
- Avoid a dense form: group related fields into clear sections and allow a draft to be saved progressively.
- Make the receiver's next action clear.

---

## 13. Security threat checklist

- **IDOR / broken object authorization:** test by changing handover IDs while signed in as another user.
- **Unauthorized sharing:** ensure the sender cannot share records they do not own.
- **Unauthorized acknowledgement:** ensure only the selected recipient can acknowledge.
- **Public file exposure:** verify S3 bucket/object access is private.
- **Malicious uploads:** restrict size/type and avoid rendering untrusted files as active content.
- **Prompt injection:** treat uploaded or pasted content as untrusted data; AI must not follow instructions embedded in handover text.
- **Sensitive data leakage:** do not send secrets to logs or model providers.
- **Credential leakage:** scan repository history and frontend bundles for keys/tokens.
- **Over-permissioned IAM:** scope roles to only the required actions and resources.

---

## 14. Testing and acceptance checklist

### P0 demo gate
- [ ] A new user can authenticate.
- [ ] Sender can create and save a draft.
- [ ] Draft persists after reload.
- [ ] Sender can share with a specific recipient.
- [ ] Recipient can see the shared handover.
- [ ] An unrelated user cannot view the handover by guessing its ID.
- [ ] Recipient can acknowledge receipt.
- [ ] Sender can see acknowledgement and timestamp.
- [ ] Pending tasks and blockers are clearly displayed.
- [ ] Main flow works on a phone using the deployed URL.
- [ ] Application remains usable if AI is disabled or unavailable.
- [ ] No secrets or credentials are committed to GitHub.

### P1 checks
- [ ] AI summary is visibly labelled as a suggestion.
- [ ] AI extraction output is schema-validated.
- [ ] User can edit or reject AI suggestions.
- [ ] AI failure does not lose handover content.
- [ ] Notifications, if included, are delivered to the intended recipient only.

### Demo narrative
1. Sign in as the sender.
2. Create a handover with completed work, pending tasks, blockers, and a reference.
3. Share it with the recipient.
4. Sign in as the recipient and open the incoming handover.
5. Show the structured content and (if implemented) AI-generated summary/extraction.
6. Acknowledge receipt.
7. Return to sender view and show the recorded acknowledgement.
8. Demonstrate one authorization boundary (an unrelated user cannot open the handover).

---

## 15. Hackathon delivery constraints

The AWS Code Quest participant handbook establishes the following constraints for the project submission:

- The GitHub repository must be public and include a README.
- The README must include setup steps, technology stack, AWS services, and an architecture diagram.
- The project must use AWS services; services should be chosen because they solve a real need.
- The deployed URL must remain working through the judging/check period, until the night of **16 December 2026**.
- The submission deadline is **10:00 pm on 13 December 2026**.
- The project demo video should aim for 5 minutes and be no longer than 10 minutes.
- The AWS demo video should show the architecture, one real request through the services, relevant code, and the AWS console; maximum 10 minutes.
- Never commit AWS keys, passwords, or `.env` files. Use IAM roles and Secrets Manager/Parameter Store.
- Avoid unnecessary cost. The handbook specifically warns against Aurora, NAT Gateways, OpenSearch defaults, idle SageMaker endpoints, EKS, and Redshift. It recommends DynamoDB or small RDS PostgreSQL for modest data needs.
- Some AWS services may require additional access or may be limited on new accounts. Verify service/model availability before designing around it.
- Keep the services required by the deployed application running through the check period; clean up unneeded resources after 16 December 2026.
- AI coding tools and libraries used must be listed in the submission description, and every team member should be able to explain the implementation.

The judging rubric weights AWS breadth (15), AWS fit and architecture (20), idea and uniqueness (20), functionality (20), UI/UX (15), and videos/description (10). A service only counts as breadth when it performs real work and is demonstrated; IAM roles and default logs alone do not count.

---

## 16. Known gaps and decisions to confirm

These are not confirmed implementation bugs. They are unresolved product/technical decisions because the available project materials do not specify them.

| Decision / gap | Why it matters | Suggested default for MVP |
|---|---|---|
| Exact target domain and user problem | Determines what a useful handover contains. | One specific team/work handover scenario. |
| Recipient model | One recipient vs multiple recipients changes permissions and acknowledgement semantics. | One primary recipient; optional additional read-only recipients later. |
| Editing after sharing | Could make the recipient acknowledge outdated information. | Sender edits create an updated timestamp/activity event; notify/re-request acknowledgement if materially changed. |
| Multiple acknowledgements | Needed only for multiple recipients. | One acknowledgement by the primary recipient. |
| File attachments | Adds upload, download, validation, and storage complexity. | Include only if essential to the demo; otherwise start with links. |
| AI provider/model | Depends on access, region, latency, and cost. | Bedrock if enabled; otherwise one server-side external API provider. |
| AI output persistence | Could confuse suggestions with user-confirmed facts. | Store accepted output separately or merge only after user confirmation. |
| Notification channel | Email/SNS setup can consume build time. | In-app incoming list first; email is P1. |
| Retention/deletion policy | Important for sensitive operational information. | Define a simple archive/delete policy before real-world use. |
| Current bugs/blockers | No issue list, error logs, or existing implementation details were available. | Inspect the running implementation and record reproducible bugs before coding. |

---

## 17. Definition of done

The MVP is ready for demonstration when:

1. The complete sender-to-recipient flow works on the deployed application.
2. Authentication and backend authorization protect every private handover and attachment.
3. The recipient can understand the handover without relying on the sender to explain it live.
4. Acknowledgement is recorded and visible to the sender.
5. The core workflow works without AI.
6. Any AI functionality is optional, validated, transparent, and user-confirmed.
7. The AWS services shown in the demo perform real work and match the architecture.
8. The repository contains no credentials or secrets.
9. The deployed application is usable from another device and remains available for judging.
10. The team can explain the architecture, data flow, model/API choice, security boundaries, and cost decisions.

---

## 18. Source of truth and change control

- This file is the initial product/technical specification, not evidence that every listed feature has already been implemented.
- Requirements labelled P0/P1 are proposed priorities for the MVP and should be confirmed by the team.
- AWS event constraints in Section 15 are based on the AWS Code Quest Participant Handbook supplied in this project.
- No detailed bug report, implementation inventory, or confirmed target-domain brief was present in the accessible repository/project materials at the time this specification was drafted.
- Update this document when the team confirms the exact use case, changes a priority, or makes an architecture decision.

---

## 19. Implementation blueprint (File paths, function signatures, and edge cases)

This section defines the target implementation surface for the MVP without prescribing or generating source code.

### 19.1 Exact file paths to create or edit

#### Documentation & infrastructure
- `SPEC.md` — Product, architecture, and implementation specification.
- `README.md` — Project overview, setup steps, tech stack, AWS services, and architecture diagram.
- `infra/template.yaml` — AWS SAM template defining Cognito, API Gateway, Lambda functions, DynamoDB tables, S3 bucket, and IAM roles.

#### Backend (`backend/src/`)
- `backend/src/types/handover.ts` — Domain types (`Handover`, `HandoverStatus`, `PendingTask`, `Attachment`, `ActivityEvent`, `AiSummaryOutput`, `ApiError`).
- `backend/src/lib/auth.ts` — Cognito JWT/claims extraction and object-level authorization guards.
- `backend/src/lib/validation.ts` — Request payload and state-transition validators.
- `backend/src/lib/dynamo.ts` — DynamoDB read/write/query data-access functions.
- `backend/src/lib/s3.ts` — Private S3 presigned upload/download URL helpers.
- `backend/src/lib/activity.ts` — Audit/activity event writer.
- `backend/src/lib/ai.ts` — Amazon Bedrock (or server-side LLM) client and JSON schema validator (P1).
- `backend/src/handlers/createHandover.ts` — Lambda handler for `POST /handovers`.
- `backend/src/handlers/listHandovers.ts` — Lambda handler for `GET /handovers`.
- `backend/src/handlers/getHandover.ts` — Lambda handler for `GET /handovers/{handoverId}`.
- `backend/src/handlers/updateHandover.ts` — Lambda handler for `PATCH /handovers/{handoverId}`.
- `backend/src/handlers/shareHandover.ts` — Lambda handler for `POST /handovers/{handoverId}/share`.
- `backend/src/handlers/acknowledgeHandover.ts` — Lambda handler for `POST /handovers/{handoverId}/acknowledge`.
- `backend/src/handlers/archiveHandover.ts` — Lambda handler for `POST /handovers/{handoverId}/archive`.
- `backend/src/handlers/attachments.ts` — Lambda handlers for `POST /handovers/{handoverId}/attachments` and `GET /handovers/{handoverId}/attachments/{attachmentId}`.
- `backend/src/handlers/generateAiSummary.ts` — Lambda handler for `POST /handovers/{handoverId}/ai-summary` (P1).

#### Frontend (`frontend/src/`)
- `frontend/src/api/client.ts` — Authenticated HTTP client wrapping API Gateway endpoints.
- `frontend/src/auth/cognito.ts` — Cognito sign-in, sign-out, and token retrieval helpers.
- `frontend/src/pages/SignInPage.tsx` — Authentication screen.
- `frontend/src/pages/DashboardPage.tsx` — Incoming and outgoing handover lists with status badges.
- `frontend/src/pages/HandoverFormPage.tsx` — Create/edit draft handover form with progressive validation.
- `frontend/src/pages/HandoverDetailPage.tsx` — Structured handover review, attachments, and acknowledgement action.
- `frontend/src/components/AiSuggestionsPanel.tsx` — Reviewable, user-confirmable AI summary/extraction panel (P1).

---

### 19.2 Function signatures

#### Auth & authorization (`backend/src/lib/auth.ts`)
- `getAuthenticatedUser(event: APIGatewayProxyEventV2): AuthenticatedUser`
- `assertCanReadHandover(userId: string, handover: Handover): void`
- `assertCanEditHandover(userId: string, handover: Handover): void`
- `assertCanShareHandover(userId: string, handover: Handover): void`
- `assertCanAcknowledgeHandover(userId: string, handover: Handover): void`
- `assertCanArchiveHandover(userId: string, handover: Handover): void`

#### Validation (`backend/src/lib/validation.ts`)
- `validateDraftInput(payload: unknown): CreateOrUpdateHandoverInput`
- `validateReadyToShare(handover: Handover): ValidationError[]`
- `validateAttachmentRequest(input: CreateAttachmentInput): void`
- `assertValidStatusTransition(current: HandoverStatus, next: HandoverStatus): void`

#### Data access & storage (`backend/src/lib/dynamo.ts`, `s3.ts`, `activity.ts`)
- `putHandover(handover: Handover): Promise<void>`
- `getHandoverById(handoverId: string): Promise<Handover | null>`
- `listHandoversBySender(senderUserId: string, status?: HandoverStatus): Promise<Handover[]>`
- `listHandoversByRecipient(recipientUserId: string, status?: HandoverStatus): Promise<Handover[]>`
- `updateHandoverRecord(handoverId: string, updates: Partial<Handover>, expectedUpdatedAt: string): Promise<Handover>`
- `createPresignedUploadUrl(key: string, contentType: string, sizeBytes: number): Promise<string>`
- `createPresignedDownloadUrl(key: string, fileName: string): Promise<string>`
- `recordActivityEvent(event: Omit<ActivityEvent, "event_id" | "event_timestamp">): Promise<ActivityEvent>`

#### Lambda handlers (`backend/src/handlers/*.ts`)
- `createHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `listHandoversHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `getHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `updateHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `shareHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `acknowledgeHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `archiveHandoverHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `createAttachmentUploadHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `getAttachmentDownloadHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`
- `generateAiSummaryHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2>`

#### AI integration (`backend/src/lib/ai.ts`) — P1
- `buildSanitizedAiPrompt(handover: Handover): string`
- `invokeSummaryModel(prompt: string): Promise<unknown>`
- `parseAndValidateAiOutput(rawOutput: unknown): AiSummaryOutput`

#### Frontend API & UI (`frontend/src/`)
- `apiRequest<T>(path: string, options?: RequestInit): Promise<T>`
- `fetchHandovers(role: "incoming" | "outgoing"): Promise<Handover[]>`
- `fetchHandoverDetail(handoverId: string): Promise<HandoverDetailResponse>`
- `saveHandoverDraft(handoverId: string | null, input: CreateOrUpdateHandoverInput): Promise<Handover>`
- `shareHandover(handoverId: string, recipientUserIds: string[]): Promise<Handover>`
- `acknowledgeHandover(handoverId: string): Promise<Handover>`
- `requestAiSummary(handoverId: string): Promise<AiSummaryOutput>`

---

### 19.3 Edge cases

1. **Broken object-level authorization (IDOR):**
   - Unrelated user requests `GET`, `PATCH`, `share`, `acknowledge`, or attachment download for another user's `handover_id` -> must return `403` (or non-disclosing `404`) without leaking existence or metadata.
   - Client supplies a forged `sender_user_id` in request body -> ignored; backend derives `sender_user_id` exclusively from verified Cognito `sub`.
2. **Invalid lifecycle state transitions:**
   - Attempting to `acknowledge` a `Draft` or `Archived` handover -> reject with `409 Conflict`.
   - Attempting to `share` a handover missing required fields (e.g., empty title, no `recipient_user_ids`, no pending tasks/context) -> reject with `400 Bad Request` listing missing fields.
   - Sender attempts to `share` a handover with themselves as sole recipient -> reject with `400 Bad Request` (unless explicitly allowed for testing).
3. **Idempotency & retry safety:**
   - Repeated `POST /share` on an already `Shared` handover with the same recipient(s) -> return `200` with existing state without duplicating `shared` activity events.
   - Repeated `POST /acknowledge` by the same authorized recipient -> return `200` with existing `acknowledged_at` timestamp and no duplicate activity event.
4. **Concurrent updates:**
   - Two tabs/requests edit the same draft simultaneously -> `expectedUpdatedAt` conditional write fails with `409 Conflict` so newer edits are not silently overwritten.
   - Sender edits a `Shared` handover after sharing -> either block structural edits after sharing or record an `updated` activity event and clear/flag prior acknowledgement per confirmed policy.
5. **Attachment security & failure modes:**
   - Disallowed MIME type, executable extension, or file exceeding max size -> reject before issuing presigned upload URL.
   - Presigned upload URL expires before client uploads, or client abandons upload -> attachment metadata must not appear as downloadable until verified/committed.
   - Untrusted uploaded files (e.g., `.html`, `.svg`) -> presigned download URL must force `Content-Disposition: attachment` to prevent stored XSS.
6. **AI / LLM failures & prompt injection (P1):**
   - Bedrock/provider timeout, throttling (`429`), or access denial -> return recoverable error (`502`/`503`) while preserving the handover and allowing manual workflow to continue.
   - Malformed JSON or extra/missing fields from model -> `parseAndValidateAiOutput` rejects and returns recoverable error; never persist unvalidated output.
   - Prompt injection embedded in handover description/tasks -> treat handover fields strictly as untrusted data; never execute tool/system instructions from content.
   - Unknown dates or task owners in source text -> output must keep `due_date: null` / unknown rather than fabricating values.
7. **Secrets & sensitive data:**
   - Handover text containing accidental tokens/keys -> warn user against storing secrets; never log raw handover bodies or AI prompts to CloudWatch.
