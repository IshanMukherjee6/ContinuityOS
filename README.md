# Handover Vault

**Handover Vault** is a secure, centralized workspace for preparing, storing, and transferring operational knowledge when responsibility for a task, project, or role moves from one person or team to another.

Built for **AWS Code Quest**. See [SPEC.md](./SPEC.md) for the complete product, security, and implementation specification.

> **Repository status:** Specification and architecture blueprint only. Source code implementation has not been scaffolded yet.

---

## Core capabilities (MVP)

- **Structured handovers:** Capture background, completed work, pending tasks (with status and due dates), blockers, decisions, and references.
- **Controlled sharing & acknowledgement:** Senders draft and share handovers with specific recipients; recipients review and record auditable acknowledgement (`Draft → Shared → Acknowledged`).
- **Private attachments (P0/P1):** Store supporting files privately in Amazon S3 and serve them via short-lived presigned URLs after backend authorization.
- **AI assistance (P1):** Optional, user-confirmed summaries, task/blocker extraction, and completeness checks using Amazon Bedrock without blocking the manual workflow.

---

## Architecture diagram

```mermaid
flowchart LR
    User["User Browser"] -->|"HTTPS"| Hosting["AWS Amplify Hosting / S3 + CloudFront"]
    User -->|"Sign-in / JWT"| Cognito["Amazon Cognito"]
    User -->|"Authenticated API Requests"| APIGW["Amazon API Gateway"]
    APIGW --> Lambda["AWS Lambda"]
    Lambda -->|"Handovers, Tasks, Audit Events"| DDB["Amazon DynamoDB"]
    Lambda -->|"Presigned URLs"| S3["Amazon S3 (Private Bucket)"]
    Lambda -->|"P1: Summaries & Extraction"| Bedrock["Amazon Bedrock"]
    Lambda -->|"P1: Notifications"| SES["Amazon SES / SNS"]
    Lambda -->|"Logs & Errors"| CW["Amazon CloudWatch"]
```

---

## Technology stack & AWS services

| Layer | Planned Technology / AWS Service | Purpose |
|---|---|---|
| Frontend | React + TypeScript (Vite) | Dashboard, handover editor, review & acknowledgement UI |
| Web Hosting | AWS Amplify Hosting (or S3 + CloudFront) | Host and serve the frontend over HTTPS |
| Authentication | Amazon Cognito | User authentication and JWT identity tokens |
| API | Amazon API Gateway | HTTPS endpoints for handover operations |
| Compute | AWS Lambda (TypeScript / Node.js) | Request validation, authorization, business logic |
| Database | Amazon DynamoDB | Handovers, tasks, attachment metadata, activity events |
| File Storage | Amazon S3 | Private storage for supporting attachments |
| AI (P1) | Amazon Bedrock | Optional handover summarization & extraction |
| Notifications (P1) | Amazon SES or SNS | Notify recipients when a handover is shared |
| Observability | Amazon CloudWatch | Lambda and API Gateway logs and monitoring |
| Secrets | AWS Secrets Manager / Parameter Store | Server-side secrets and configuration |
| IaC | AWS SAM (`infra/template.yaml`) | Infrastructure provisioning and deployment |

---

## Setup steps (planned structure)

> **Security rule:** Never commit `.env` files, AWS access keys, passwords, or tokens to Git. Use IAM roles for service-to-service access and AWS Secrets Manager or Parameter Store for sensitive configuration.

### Prerequisites
- Node.js 20+
- AWS CLI configured with an appropriate IAM profile
- AWS SAM CLI (for backend/infrastructure deployment)

### Planned local & deployment workflow
1. **Review the specification:** Read [SPEC.md](./SPEC.md) (Sections 8–19) before scaffolding `infra/`, `backend/`, and `frontend/`.
2. **Deploy backend & AWS resources:**
   ```bash
   sam build --template-file infra/template.yaml
   sam deploy --guided
   ```
3. **Configure frontend environment:** Set the deployed API Gateway URL and Cognito User Pool/Client IDs in your local untracked environment configuration (never commit secrets).
4. **Run frontend locally:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. **Deploy frontend:** Connect the repository to AWS Amplify Hosting (or upload the production build to S3 + CloudFront).

---

## Cost & hackathon guardrails

- Uses serverless, pay-per-use AWS services (Lambda, API Gateway, DynamoDB, S3, Cognito) to avoid idle costs.
- Avoids high-idle-cost services (e.g., Aurora, NAT Gateways, OpenSearch defaults, idle SageMaker endpoints, EKS, Redshift).
- Keep deployed demo resources active through the judging period (**16 December 2026**), then tear down unneeded resources.
