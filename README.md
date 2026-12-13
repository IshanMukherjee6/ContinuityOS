# ContinuityOS

> **People graduate. Knowledge shouldn't.**

ContinuityOS is an institutional-memory and succession-intelligence concept for teams that need to transfer operational knowledge when a person leaves a role. It is being developed for **AWS CodeQuest 2026 · Track 7 — Handover Vault**.

The goal is to make handovers understandable, traceable and actionable—not just a collection of files or chat messages.

## Repository and implementation status

**Important:** This main branch is an earlier project scaffold containing the product specification, an AWS SAM template and a reference architecture diagram. It is not the complete integrated application.

The integrated application and its implementation documentation are on the [integration/release branch](https://github.com/IshanMukherjee6/ContinuityOS/tree/integration/release). That branch's recorded checkpoint, b6b48c4, had 43 backend tests and 29 frontend tests passing, with SAM validation, linting, build and all 16 Lambda package checks reported as passing. Those results apply to that checkpoint, **not to this main branch**.

No live AWS deployment is asserted by this README. A SAM template or a successful local build does not prove that resources have been deployed or that cloud integrations work.

## Product capabilities

The integrated release branch describes these workflows:

- **Structured handovers:** create, edit, share with a successor, acknowledge and archive operational knowledge.
- **Knowledge Debt:** measure required knowledge still awaiting successor acknowledgement. Saving or sharing a handover does not count as transfer completion; acknowledgement does.
- **Graduation Impact Simulator:** model departures and surface exposed processes and continuity risks.
- **AI Exit Interview:** suggest follow-up questions and structured knowledge for an outgoing owner's review. Suggestions require human review; manual entry remains available.
- **Attachment handling:** support private file storage and controlled upload/download workflows.

These are product capabilities of the integrated release; do not infer that every capability is implemented or runnable from this scaffold branch.

## Architecture

The diagram below is the project's **reference architecture**, not evidence of a deployed environment.

![ContinuityOS AWS reference architecture](./aws-architecture.svg)

[Open the standalone architecture diagram](./aws-architecture.svg)

The intended flow is:

1. A React and TypeScript browser application provides the user interface.
2. Amazon Cognito handles sign-in and issues identity tokens.
3. Amazon API Gateway HTTP API validates JWTs through a Cognito authorizer.
4. AWS Lambda performs server-side validation, authorization and application logic.
5. Amazon DynamoDB stores handover and related application records.
6. A private Amazon S3 bucket stores supporting attachments accessed through presigned URLs.
7. Amazon Bedrock is an optional AI integration; availability, permissions and model compatibility must be verified before enabling it.
8. AWS Amplify Hosting is shown as a planned frontend hosting option, subject to account availability.

## Technology and AWS services

| Area | Technology / service | Intended responsibility |
|---|---|---|
| Frontend | React, TypeScript | Browser application |
| Backend | AWS Lambda, Node.js, TypeScript | Server-side application logic |
| API | Amazon API Gateway HTTP API | HTTP entry point and JWT authorization |
| Identity | Amazon Cognito | User sign-in and identity tokens |
| Database | Amazon DynamoDB | Handover and application records |
| File storage | Amazon S3 | Private supporting attachments |
| AI (optional) | Amazon Bedrock | AI-assisted summaries and suggestions |
| Infrastructure | AWS SAM / CloudFormation | Infrastructure definition and deployment |
| Hosting (planned) | AWS Amplify Hosting | Frontend hosting |

The SAM template currently in this branch specifies the Node.js 20 Lambda runtime. The integrated release branch uses a newer application build and should be treated as its own version; do not mix configuration or setup commands between branches.

## Repository contents on this branch

- SPEC.md — product and technical specification, proposed workflows, security checklist and implementation blueprint.
- infra/template.yaml — AWS SAM infrastructure template for the initial Handover Vault scaffold.
- aws-architecture.svg — reference architecture diagram.
- README.md — project overview and branch status.

The current infra/template.yaml references a backend/ CodeUri, but this branch does not contain the backend package/source tree required by that template. Consequently, the template is **not deployable from this branch as checked out**.

## Getting the integrated application

To work with the integrated application rather than this scaffold, clone the integration/release branch:

    git clone --branch integration/release https://github.com/IshanMukherjee6/ContinuityOS.git
    cd ContinuityOS

Use the setup, test and deployment instructions in that branch's README and [deployment runbook](https://github.com/IshanMukherjee6/ContinuityOS/blob/integration/release/docs/F08_DEPLOYMENT.md). Do not run deployment commands from this scaffold README against the integrated release without following its runbook.

## Local development and verification

This main branch does not currently contain the frontend or backend package manifests, so it has no reproducible application install, development-server or test commands of its own.

For integrated application setup and tests, use the integration/release branch instructions. Its reported 72 passing tests are local automated tests; they are not live AWS end-to-end verification.

## Deployment status

**Live AWS deployment: not verified by this README.**

Before deploying any branch:

- Confirm account-owner and event-organiser approval, region, budget, service access and retention window.
- Review the exact SAM template and change set, especially IAM permissions, API CORS/authentication, storage settings and any optional AI permissions.
- Configure the approved frontend origin and Cognito settings.
- Use temporary, least-privilege AWS credentials or roles; never commit credentials, tokens, passwords or secret-bearing environment files.
- Test authentication, authorization, handover lifecycle and attachment access against the deployed environment.
- Keep local mock/demo results separate from live AWS results.

The integrated release branch contains the more detailed deployment runbook. A live deployment should only be claimed after the resources have actually been provisioned and the cloud acceptance checks have passed.

## Security principles

- Enforce record-level authorization in backend handlers, not only in the UI.
- Keep handover documents in private object storage.
- Use short-lived presigned URLs for authorized file access.
- Validate uploaded file type and size; treat uploaded content as untrusted.
- Treat AI output as untrusted suggestions and require human review before it becomes authoritative.
- Use fictional demonstration data.
- Never commit AWS access keys, session tokens, passwords, API keys or secret-bearing environment files.
- If a credential is exposed, revoke or rotate it; deleting the file alone is insufficient.

## Project references

- [Product and technical specification](./SPEC.md)
- [AWS reference architecture](./aws-architecture.svg)
- [Integrated application branch](https://github.com/IshanMukherjee6/ContinuityOS/tree/integration/release)
- [Integrated release deployment runbook](https://github.com/IshanMukherjee6/ContinuityOS/blob/integration/release/docs/F08_DEPLOYMENT.md)
