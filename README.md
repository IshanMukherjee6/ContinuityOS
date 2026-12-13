# ContinuityOS

**People graduate. Knowledge shouldn't.**

AWS CodeQuest 2026 · Track 7 — Handover Vault

When a student leader graduates, their successor may inherit a folder of documents without knowing which promises were made, who approves a budget, or which deadline comes next. ContinuityOS links operational knowledge to a named successor and records when that person acknowledges it.

**Release status** — The application has passed local automated tests and offline AWS SAM packaging. Live AWS deployment and end-to-end cloud verification are pending. A public demo URL is not yet available.

## Three signature features

- **Knowledge Debt** measures the weight of required knowledge still awaiting acknowledgement. Select a missing requirement to start a linked handover. Saving or sharing it leaves the debt unchanged until the successor acknowledges it.
- **Graduation Impact Simulator** models departures and identifies exposed processes. Transferring knowledge can close a documentation gap while responsibility for the work remains unassigned.
- **AI Exit Interview** asks follow-up questions on an owner's editable draft. The owner reviews suggestions before adding them. Manual entry remains available when AI is disabled or unavailable.

## Try the local demo

Use a recent Node.js 22 release (22.22.0 recommended) and npm. Run these commands in PowerShell from the repository root. The development demo uses fictional identities and browser storage.

```powershell
npm.cmd --prefix frontend ci
$env:VITE_USE_MOCKS = 'true'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open [the local application](http://127.0.0.1:5174/). Sign in as **Lina Sen** and record the Knowledge Debt and simulation results for her departure. Select a missing requirement, save the operational steps, and share with **Kai Rao**. Switch to Kai in the same browser, acknowledge the handover, then compare the debt and repeat the same simulation. Use fictional information only.

After stopping Vite, remove the session override with `Remove-Item Env:VITE_USE_MOCKS`. Production builds exclude the demo adapter. The demo does not verify Cognito, S3 or Bedrock.

## Architecture

The React and TypeScript frontend uses Vite and AWS Amplify Auth. AWS SAM defines 16 Node.js 22 Lambda functions, four on-demand DynamoDB tables and private, versioned attachment storage.

```mermaid
flowchart LR
    Web["React app · Amplify Hosting"] -->|SRP sign-in| Auth["Amazon Cognito"]
    Web -->|Access token| API["API Gateway HTTP API"]
    API -->|JWT authorizer| Auth
    API --> Functions["Lambda · TypeScript"]
    Functions -->|Membership, handovers, activity and metadata| DB["DynamoDB"]
    Functions -->|Verify object and pin version| Files["Private S3 bucket"]
    Web -->|Presigned PUT and GET| Files
    Functions -.->|Optional interview and summary| AI["Amazon Bedrock"]
```

The API checks organisation membership and handover permissions. The browser sends the Cognito token only to the API. Attachment uploads remain pending until the backend checks object metadata and records the verified version.

## Build and test

After installing the frontend dependencies above, run the following from the root. Both test suites use local fixtures or mocked services.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix backend run typecheck
npm.cmd --prefix backend run build
npm.cmd --prefix backend test
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

## AWS deployment

Start with the [deployment runbook](docs/F08_DEPLOYMENT.md). Run `node infra/stage.mjs` before SAM validation and build. The runbook includes offline package checks, approval and cost gates, the deployment command, demo account setup, explicit seeding and version-aware cleanup.

Establish an approved HTTPS hosting origin first. After deploying the stack, map its API and Cognito outputs to the public settings in [frontend/.env.example](frontend/.env.example), set `VITE_USE_MOCKS=false`, rebuild, and publish to the same Amplify branch. Bedrock stays disabled unless a compatible model is approved.

## Project references

- [Interview and attachment API contract](docs/API_CONTRACT.md)
- [Soumain's succession handoff and integration notes](docs/SUCCESSION_HANDOFF.md)
- [Original Handover Vault design brief](SPEC.md)
- [SAM resource definitions](infra/template.yaml)

The architecture builds on Ishan Mukherjee's original Handover Vault diagram. The integrated backend test suite also adapts his authorization, attachment and AI interview cases from `2ba1c7e`.
