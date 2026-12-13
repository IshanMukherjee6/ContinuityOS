# ContinuityOS — AI Exit Interview API Contract

## Endpoint
`POST /handovers/{handoverId}/ai-interview`

- **Authentication:** Required (Cognito access token with an explicit organisation mapping via API Gateway HTTP API authorizer).
- **Authorization:** Caller must be an authorized editor of `{handoverId}` (`sender_user_id`) and the handover must be in `Draft` status (`assertCanEditHandover`). Requests from recipients, unrelated users, or for non-`Draft` handovers (`Shared`, `Acknowledged`, `Archived`) are rejected (`403 FORBIDDEN` or `409 INVALID_STATE`) before invoking Bedrock.

## Request Body (`AiExitInterviewRequest`)

```json
{
  "category": "Sponsorships",
  "requirements": [
    {
      "requirement_id": "req-spon-outreach",
      "label": "Sponsor shortlisting and pitch process",
      "importance": "Required",
      "criticality": "High"
    }
  ],
  "currentAnswer": "We contacted local businesses using Instagram and email.",
  "history": [
    {
      "question": "How did you manage sponsor outreach?",
      "answer": "We used a shared spreadsheet."
    }
  ],
  "finishRequested": false
}
```

### Limits
- `currentAnswer`: required, max 4000 characters.
- `history`: send at most the last 10 turns, with each question/answer truncated to 2000 characters.

## Response (`AiExitInterviewResponse`, `200 OK`)

```json
{
  "status": "continue",
  "nextQuestion": "How were local businesses shortlisted, and where were commitments recorded?",
  "summary": "Outreach was conducted via Instagram and email using a shared spreadsheet.",
  "knowledgeItems": [
    {
      "title": "Sponsor Outreach Channels",
      "requirement_id": "req-spon-outreach",
      "content": "Contacted local businesses via Instagram and email.",
      "source_turn_index": 0
    }
  ],
  "missingRequirements": [
    {
      "requirement_id": "req-spon-outreach",
      "reason": "Shortlisting criteria and commitment tracking are not yet described.",
      "suggested_follow_up": "How were businesses shortlisted?"
    }
  ],
  "warnings": []
}
```

## Error Responses
- `400 Bad Request` (`VALIDATION_ERROR`, `INPUT_TOO_LARGE`, `INVALID_JSON`)
- `401 Unauthorized` (`UNAUTHORIZED`)
- `403 Forbidden` (`FORBIDDEN`)
- `409 Conflict` (`INVALID_STATE`)
- `404 Not Found` (`NOT_FOUND`)
- `502 Bad Gateway` (`AI_INVALID_OUTPUT`, `AI_EMPTY_RESPONSE`)
- `503 Service Unavailable` (`AI_UNAVAILABLE`) — recoverable; manual handover entry remains available.

---

## F06C client integration

Reuse F04's authenticated `apiRequest` for every API route. Mount the existing
`ExitInterviewPanel` only on saved owner drafts with `handoverId`, `category`,
`requirements`, `onSubmitTurn(id, payload)`, `onApproveKnowledge(items, summary)`
and optional `onCancel`. Map requirement title to label. Use
`submitAiExitInterviewTurn(id, AiExitInterviewRequest): Promise<AiExitInterviewResponse>`.
The component returns accepted items and an explicitly approved summary only.
An empty summary leaves existing text untouched. Merge approved content and selected
IDs into the editor, then use the existing draft save workflow. Neither AI handler
writes drafts. Manual entry remains available on 503.

Category and handover title limits are 128 and 256 characters. Supply up to 50
organisation requirements with labels up to 256 characters. Prompt and response
text limits are 48,000 and 16,384 UTF-8 bytes. Generation is capped at 1,024
tokens. Source indices start at zero in the supplied history, with the current
answer at history.length. Missing, blank or disabled model settings return 503
without a model call.

## Confirmed attachments contract

All paths below are relative to `/handovers/{handoverId}/attachments`.

| Client | HTTP | Body | Success |
|---|---|---|---|
| createAttachmentUpload | POST collection | `CreateAttachmentInput {file_name:string, content_type:string, size_bytes:number}` | 201 `{attachment:Attachment, upload_url:string}` |
| verifyAttachmentUpload | POST `/{attachmentId}/verify` | none | 200 `{attachment:Attachment}` |
| getAttachmentDownload | GET `/{attachmentId}` | none | 200 `{download_url:string, attachment:Attachment}` |

The owner selects a file up to 10 MiB in a Draft. PUT the raw file with exactly
the declared Content-Type to upload_url using a separate fetch, credentials omitted,
no Cognito bearer or extra headers. The browser supplies Content-Length. Use the
existing approved S3 CORS origins and Content-Type allowance. Verify after successful
PUT and require Committed status. Retry verification on transient conflicts. For an
expired URL or incorrect file, request a new upload. A committed retry returns the
same version. Only authorised readers can obtain a download URL. Do not log signed URLs.

The SAM template enables bucket versioning. HeadObject must return size, type and a
non-null VersionId. Committed records include `s3_version_id`. Downloads sign that
exact version even after later PUTs. Retain referenced versions. Older unversioned
records need re-upload or controlled migration. Keep private encryption, public
access blocks and HTTPS enforcement. Test actual preflight, upload and replay
against a versioned bucket before release.

## F07 Lambda permissions and settings

All handlers require SUCCESSION_TABLE and HANDOVERS_TABLE plus Query on
SuccessionTable for membership. Use API Gateway's existing JWT authorizer and access
scope. Preserve Node 22, approved CORS, throttling, seven-day logs and conditional
model-specific permissions. Retain F05A core permissions unless narrowed below.

| Function | Handler under dist/handlers/ | Additional configuration and permissions |
|---|---|---|
| AiExitInterviewFunction | aiExitInterview.aiExitInterviewHandler | Handovers GetItem, BEDROCK_MODEL_ID and conditional InvokeModel on the selected model only, also for summary |
| VerifyAttachmentUploadFunction | attachments.verifyAttachmentUploadHandler | ATTACHMENTS_TABLE, ACTIVITY_TABLE, ATTACHMENTS_BUCKET. Handovers GetItem and ConditionCheckItem, Attachments GetItem and UpdateItem, Activity PutItem, S3 GetObject for HEAD |
| Existing upload | attachments.createAttachmentUploadHandler | ATTACHMENTS_TABLE, ATTACHMENTS_BUCKET. Handovers GetItem, Attachments PutItem and S3 PutObject. Remove unused activity write |
| Existing download | attachments.getAttachmentDownloadHandler | ATTACHMENTS_TABLE, ATTACHMENTS_BUCKET. Handovers and Attachments GetItem, S3 GetObjectVersion |

Scope S3 actions to the bucket's `handovers/*` keys. Verification uses a DynamoDB
transaction for a draft-owner condition, pending-only update and single activity.
Keep ACTIVITY_TABLE for core mutations and detail, ATTACHMENTS_TABLE for detail.
Run `node infra/stage.mjs` from the repository root before SAM build. The template's
`CodeUri` points to `.cache/lambda/` relative to `infra/`. See the
[deployment runbook](F08_DEPLOYMENT.md) for package verification.
