# ContinuityOS

> **A secure institutional-memory and succession-intelligence workspace for operational continuity.**

ContinuityOS helps organisations prepare, share, and acknowledge operational handovers so critical knowledge is less likely to disappear when experienced employees or leaders leave.

**AWS CodeQuest 2026 · Track 7: Handover Vault**

![ContinuityOS AWS architecture](./aws-architecture.svg)

[View the standalone AWS architecture diagram](./aws-architecture.svg)

## The problem

Important operational knowledge often lives in people's heads, scattered documents, and informal conversations. When a key person leaves, successors may inherit responsibilities without the context, procedures, or relationships needed to perform them safely.

ContinuityOS provides a structured handover workspace and is designed to extend that workflow with knowledge-gap measurement, departure-impact analysis, and AI-assisted knowledge capture.

## Core capabilities

### Secure handover lifecycle
- Create and edit structured operational handovers.
- Share a handover with a designated successor.
- Allow the successor to review and acknowledge receipt.
- Track handover status and activity history.
- Attach supporting documents stored privately in Amazon S3.

### Knowledge Debt
A deterministic view of required operational knowledge that is missing, incomplete, or not yet transferred and acknowledged. It is intended to make knowledge gaps visible and actionable.

### Graduation Impact Simulator
A departure scenario for a selected person or role. Using available operational dependencies and knowledge records, it is intended to surface affected processes, risks, and corrective actions.

### AI Exit Interview
An AI-assisted workflow intended to use Amazon Bedrock to suggest follow-up questions and structured knowledge from an outgoing person's answers. Generated content must be validated and reviewed by a human before it becomes authoritative handover information.

> **Implementation status:** The core handover workspace and AWS architecture below are based on the existing project README and project blueprint. Knowledge Debt, the Graduation Impact Simulator, and AI Exit Interview are product capabilities described in the project plan; verify their implementation in the current branch before presenting them as completed features. Amazon Bedrock is identified as optional / P1 in the existing technical README.

## AWS architecture

The architecture diagram is available above and separately at [aws-architecture.svg](./aws-architecture.svg).

### Request and data flow

1. A user accesses the React + TypeScript browser application.
2. Amazon Cognito handles sign-in and issues identity tokens.
3. The frontend sends authenticated requests to Amazon API Gateway (HTTP API) using its JWT authorizer.
4. AWS Lambda performs server-side validation, authorisation, and business logic.
5. Lambda reads and writes handover, attachment metadata, and activity records in Amazon DynamoDB.
6. Supporting files are stored in a private Amazon S3 bucket and accessed through presigned URLs.
7. Amazon Bedrock may optionally support AI summaries and missing-information suggestions (P1); generated output should be validated and confirmed by the user.

### AWS service responsibilities

| AWS service | Responsibility |
|---|---|
| Amazon Cognito | User sign-in and JWT identity |
| Amazon API Gateway (HTTP API) | Authenticated API entry point with JWT authorizer |
| AWS Lambda | Validation, authorisation, and application business logic |
| Amazon DynamoDB | Handovers, attachment metadata, and activity records |
| Amazon S3 | Private supporting attachments with presigned URL access |
| Amazon Bedrock (optional / P1) | AI summary and missing-information suggestions |
| AWS Amplify Hosting (planned) | Frontend hosting, subject to account availability |
| AWS SAM | Infrastructure build and deployment |

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript |
| Backend | AWS Lambda, Node.js 20, TypeScript |
| API and authentication | Amazon API Gateway (HTTP API), Amazon Cognito (JWT Authorizer) |
| Data and file storage | Amazon DynamoDB, Amazon S3 (private bucket with presigned URLs) |
| AI (P1) | Amazon Bedrock (optional, user-confirmed summary and missing-information suggestions) |
| Infrastructure | AWS Serverless Application Model (SAM) |

## Repository layout

The known infrastructure template path is `infra/template.yaml`. The full repository structure may include additional directories; check the current tree before relying on paths not listed here.

```text
.
├── infra/
│   └── template.yaml
├── SPEC.md
└── README.md
```

## Setup and deployment

### Prerequisites

- Node.js 20
- npm
- AWS CLI configured for the target AWS account
- AWS SAM CLI
- Access to the AWS resources and permissions required by the SAM template

### 1. Clone the repository

```bash
git clone https://github.com/IshanMukherjee6/ContinuityOS.git
cd ContinuityOS
```

### 2. Build and deploy infrastructure and backend

Run the following commands from the repository root:

```bash
sam build -t infra/template.yaml
sam deploy --guided
```

Follow the SAM prompts and review the resources and permissions before confirming deployment.

### 3. Configure the frontend

Set `VITE_API_BASE_URL` to the `ApiUrl` output from the SAM deployment. Configure the Cognito `UserPoolId` and `UserPoolClientId` using the values produced by the deployed stack and the exact configuration mechanism expected by the frontend.

Do not commit AWS credentials, passwords, access tokens, or secret-bearing environment files.

### 4. Local development

Use the package scripts and environment-variable names defined by the current frontend and backend manifests. They are the source of truth; do not assume commands or configuration keys that are not present in the repository.

If local development uses mock APIs or fictional seed data, label that mode clearly. Mock behaviour must never be represented as a live AWS integration, and production mode must not silently fall back to fake authentication.

## Security and privacy

- Require valid authentication for protected API operations.
- Enforce record-level authorisation in backend code, not only in the UI.
- Keep handover documents in a private S3 bucket.
- Use scoped, short-lived presigned URLs where appropriate.
- Validate attachment type and size.
- Treat uploaded documents and AI output as untrusted input.
- Validate generated AI structures and require user confirmation before saving.
- Use fictional demonstration data.
- Never commit AWS keys, session tokens, passwords, API keys, or secret-bearing `.env` files.
- If a credential is exposed, revoke or rotate it; deleting the file alone is insufficient.

## API and integration conventions

The existing frontend API client, backend handlers, and [SPEC.md](./SPEC.md) are the authoritative references for current behaviour. Do not invent endpoint paths or request/response formats from this README. Coordinate API changes by agreeing on the HTTP method, route, request and response schemas, validation, authorisation, and error behaviour before implementing both sides.

## Suggested demonstration flow

Demonstrate only capabilities that are implemented and working in the current build:

1. Sign in using the configured Cognito user.
2. Create or open an operational handover.
3. Add relevant structured information and supporting attachments.
4. Share the handover with its intended successor.
5. Sign in as the authorised successor and review the handover.
6. Acknowledge receipt and show the resulting activity/status update.
7. If implemented, demonstrate Knowledge Debt, a departure simulation, and the AI-assisted exit interview.
8. Explain which AWS services were actually invoked during the demonstration.

## Team workflow

- Work on assigned feature branches and respect file ownership boundaries.
- Coordinate shared API contracts and infrastructure changes before editing them.
- Do not force-push or rewrite shared history.
- Run relevant builds and tests before merging, and report actual results.
- Disclose AI coding tools and third-party components actually used in the competition submission.

## Further documentation

- [Project specification](./SPEC.md)
- [AWS architecture diagram](./aws-architecture.svg)

