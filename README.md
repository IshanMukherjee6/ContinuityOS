# Handover Vault

A secure, structured workspace for preparing, sharing, and acknowledging operational handovers on AWS.

## Tech Stack
- **Frontend:** React + TypeScript
- **Backend:** AWS Lambda (Node.js 20 / TypeScript)
- **API & Auth:** Amazon API Gateway (HTTP API) + Amazon Cognito (JWT Authorizer)
- **Storage:** Amazon DynamoDB + Amazon S3 (private bucket with presigned URLs)
- **AI (P1):** Amazon Bedrock (optional, user-confirmed summary & missing-info suggestions)

## Architecture

```
Browser (React)
   │
   ├──► Amazon Cognito (Sign-in / JWT)
   │
   └──► Amazon API Gateway (HTTP API + JWT Authorizer)
           │
           └──► AWS Lambda (Authz, Validation, Business Logic)
                   ├──► Amazon DynamoDB (Handovers, Attachments, Activity)
                   ├──► Amazon S3 (Private Attachments via Presigned URLs)
                   └──► Amazon Bedrock (Optional AI Summary, P1)
```

## Setup & Deployment

1. **Deploy Infrastructure & Backend (AWS SAM):**
   ```bash
   sam build -t infra/template.yaml
   sam deploy --guided
   ```
2. **Configure Frontend:**
   Set `VITE_API_BASE_URL` to the `ApiUrl` output from SAM deploy, and configure Cognito `UserPoolId` / `UserPoolClientId`.
3. **See Specification:**
   Full product, security, and implementation details are documented in [SPEC.md](./SPEC.md).
