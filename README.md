# ContinuityOS

**People graduate. Knowledge shouldn't.**

AWS CodeQuest 2026 · Track 7 — Handover Vault

ContinuityOS is an institutional-memory and succession-intelligence platform for student organisations. It helps outgoing leaders capture operational knowledge, transfer it to named successors, and identify continuity risks before leadership changes.

When a student leader graduates, their successor may inherit a folder of documents without knowing which promises were made, who approves a budget, or which deadline comes next. ContinuityOS links operational knowledge to a named successor and records when that person acknowledges it.

## Release and verification status

**Locally verified:** 43 backend tests passed; 29 frontend tests passed (72 combined). SAM validation, SAM linting and SAM build passed. All 16 Lambda packages were verified at the documented release checkpoint.

**Not yet verified in AWS:** Live AWS deployment, cloud end-to-end acceptance, Amplify publication and a public demo URL. The local demo and offline SAM packaging do not establish that Cognito, API Gateway, Lambda, DynamoDB, S3 or Bedrock are operating in a deployed account.

## Features

- **Knowledge Debt** measures the weighted operational knowledge still awaiting successor acknowledgement. Saving or sharing a handover does not reduce debt; acknowledgement does.
- **Graduation Impact Simulator** models selected member departures and identifies exposed processes, missing knowledge dependencies and unassigned responsibilities.
- **AI Exit Interview** asks targeted follow-up questions and proposes structured knowledge. The outgoing owner reviews and explicitly accepts suggestions; manual entry remains available if AI is disabled or unavailable.
- **Structured handovers** support drafting, sharing, acknowledgement, archival and activity history.
- **Secure attachments** use pending-upload records, presigned S3 transfers, backend metadata verification and pinned object versions.

## Architecture

The diagram shows the intended request and data flow defined by the SAM template. Bedrock is optional and disabled unless explicitly configured.

![ContinuityOS AWS architecture](docs/architecture.png)

The React client signs in with Amazon Cognito and sends its access token to API Gateway. The HTTP API applies a Cognito JWT authorizer before invoking TypeScript Lambda handlers. Lambda functions use scoped IAM permissions to access DynamoDB and private S3 storage. The browser transfers attachment bytes directly to S3 using short-lived presigned URLs; the backend verifies the uploaded object and records its version. Optional AI summary and interview routes invoke Amazon Bedrock only when the model parameter is enabled.

## Technology stack

| Layer | Technology |
|---|---|
| Web application | React 19, TypeScript, Vite 8 |
| Authentication client | AWS Amplify Auth |
| API | Amazon API Gateway HTTP API |
| Identity | Amazon Cognito User Pool and JWT authorizer |
| Backend | 16 AWS Lambda functions, Node.js 22, TypeScript |
| Database | Four on-demand Amazon DynamoDB tables |
| File storage | Private, versioned Amazon S3 bucket with SSE-S3 |
| AI | Amazon Bedrock (optional; disabled by default) |
| Infrastructure | AWS SAM / CloudFormation |
| Logs | Amazon CloudWatch Logs (7-day retention) |
| Tests | Node.js test runner, TypeScript and mocked/local fixtures |

## Local setup

Prerequisites: Node.js 22 (22.22.0 recommended), npm, Git. PowerShell commands below are run from the repository root.

Install the frontend dependencies and start the fictional local demo:

```powershell
npm.cmd --prefix frontend ci
$env:VITE_USE_MOCKS = 'true'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open [http://127.0.0.1:5174/](http://127.0.0.1:5174/). Sign in as **Lina Sen**, inspect her Knowledge Debt and departure simulation, create and share a handover with **Kai Rao**, then switch to Kai in the same browser and acknowledge it. Compare the debt and repeat the simulation. Use fictional information only.

Stop Vite with Ctrl+C. Remove the session override:

```powershell
Remove-Item Env:VITE_USE_MOCKS
```

The local demo uses browser storage and fictional identities. It does not test live Cognito, S3 or Bedrock. Production builds do not use the mock adapter.

## Build and test

Install backend dependencies:

```powershell
npm.cmd --prefix backend ci
```

Run the backend checks:

```powershell
npm.cmd --prefix backend run typecheck
npm.cmd --prefix backend run build
npm.cmd --prefix backend test
```

Run the frontend checks:

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

The release verification report recorded 43 passing backend tests and 29 passing frontend tests. These suites use local fixtures or mocked services; they are not live AWS integration tests.

## AWS deployment

Read [docs/F08_DEPLOYMENT.md](docs/F08_DEPLOYMENT.md) before provisioning anything. It is the operational runbook and includes:

1. Account-owner and organiser approval, budget and region checks.
2. Offline staging, SAM validation, linting, build and 16-package verification.
3. Manual Amplify hosting setup and approval of its HTTPS origin.
4. SAM deployment with reviewed change set, IAM permissions and outputs.
5. Explicit creation and mapping of fictional Cognito users, followed by separately approved seed execution.
6. Frontend configuration and publication to the same Amplify branch.
7. Live acceptance checks, retention through the event evaluation window, and version-aware cleanup.

For the first stack, leave `DevelopmentOrigin` and `BedrockModelId` empty. Set the frontend's public configuration from the deployed stack outputs in [frontend/.env.example](frontend/.env.example), set `VITE_USE_MOCKS=false`, rebuild, and publish. Never put AWS credentials, tokens, passwords, client secrets or `.env` files in Git.

**Deployment status remains pending** until a real AWS account has been provisioned and the runbook's live acceptance checks have passed. Do not present local test results as proof of cloud deployment.

## Project references

- [Deployment runbook](docs/F08_DEPLOYMENT.md)
- [AI Exit Interview and attachment API contract](docs/API_CONTRACT.md)
- [Succession feature integration handoff](docs/SUCCESSION_HANDOFF.md)
- [Original Handover Vault specification](SPEC.md)
- [AWS SAM template](infra/template.yaml)
