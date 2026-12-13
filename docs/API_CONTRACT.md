# ContinuityOS — AI Exit Interview API Contract

## Endpoint
`POST /handovers/{handoverId}/ai-interview`

- **Authentication:** Required (Cognito JWT Bearer token via API Gateway HTTP API authorizer).
- **Authorization:** Caller must be an authorized editor of `{handoverId}` (`sender_user_id`) and the handover must be in `Draft` status (`assertCanEditHandover`). Requests from recipients, unrelated users, or for non-`Draft` handovers (`Shared`, `Acknowledged`, `Archived`) are rejected (`403 FORBIDDEN` or `409 INVALID_STATE`) before invoking Bedrock.

## Request Body (`AiExitInterviewRequest`)

```json
{
  "category": "Sponsorships",
  "requirements": [
    {
      "requirement_id": "req-sponsor-pitch",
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
- `history`: bounded to the most recent 10 turns; each question/answer truncated to 2000 characters.

## Response (`AiExitInterviewResponse`, `200 OK`)

```json
{
  "status": "continue",
  "nextQuestion": "How were local businesses shortlisted, and where were commitments recorded?",
  "summary": "Outreach was conducted via Instagram and email using a shared spreadsheet.",
  "knowledgeItems": [
    {
      "title": "Sponsor Outreach Channels",
      "requirement_id": "req-sponsor-pitch",
      "content": "Contacted local businesses via Instagram and email.",
      "source_turn_index": 0
    }
  ],
  "missingRequirements": [
    {
      "requirement_id": "req-sponsor-pitch",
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
- `404 Not Found` (`NOT_FOUND`)
- `502 Bad Gateway` (`AI_INVALID_OUTPUT`, `AI_EMPTY_RESPONSE`)
- `503 Service Unavailable` (`AI_UNAVAILABLE`) — recoverable; manual handover entry remains available.

---

## Attachment Verification & S3 CORS Coordination (for Infrastructure Owner)

`backend/src/handlers/attachments.ts` implements `PendingUpload` → S3 `PUT` → `HeadObjectCommand` verification → `Committed` via `verifyAttachmentUploadHandler`. To wire this end-to-end, `infra/template.yaml` (owned by Karan) requires:

1. **S3 Bucket CORS (`AttachmentsBucket`):**
   Add `CorsConfiguration` allowing browser `PUT` uploads to presigned URLs (e.g., `AllowedMethods: [PUT, GET, HEAD]`, `AllowedOrigins` matching frontend origin(s), `AllowedHeaders: ["*"]`, `ExposedHeaders: ["ETag"]`).
2. **Attachment Verification Lambda & Route:**
   - **Handler:** `dist/handlers/attachments.verifyAttachmentUploadHandler`
   - **Proposed Route:** `POST /handovers/{handoverId}/attachments/{attachmentId}/verify` (Cognito JWT authorizer)
   - **Authorization:** Caller must be `sender_user_id` of a `Draft` handover (`assertCanEditHandover`).
   - **Policies:** `DynamoDBReadPolicy` (`HandoversTable`), `DynamoDBCrudPolicy` (`AttachmentsTable`, `ActivityTable`), `S3ReadPolicy` (`AttachmentsBucket` for `HeadObject`).
3. **Frontend API Client (`frontend/src/api/client.ts`):**
   Add a client method to call the verification endpoint after the browser `PUT` to the presigned S3 upload URL completes.
