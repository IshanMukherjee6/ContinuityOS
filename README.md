Project URL: https://continuityos.amplify.app/
# ContinuityOS

**People graduate. Knowledge shouldn't.**

AWS CodeQuest 2026 · Track 7 — Handover Vault

When a student leader graduates, their successor may inherit a folder of documents without knowing which promises were made, who approves a budget, or which deadline comes next. ContinuityOS links operational knowledge to a named successor and records when that person acknowledges it.

[Open the public demonstration](https://continuityos.amplify.app) · [Demo source on demo/public-preview](https://github.com/IshanMukherjee6/ContinuityOS/tree/demo/public-preview)

**AWS Amplify Hosting serves the public demo.** Choose a fictional identity on the sign-in screen. Changes stay in this browser. Use fictional information only. The hosted build may differ visually from this integration branch.

**Production status** — The application passed local tests and offline SAM packaging for 16 Lambda functions. Deployment and live verification of Cognito, API Gateway, Lambda, DynamoDB, S3 and Bedrock are pending. The demo does not perform live file transfers or AI inference.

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

## Intended AWS production architecture

The React and TypeScript frontend uses Vite and AWS Amplify Auth. AWS SAM defines 16 Node.js 22 Lambda functions, four on-demand DynamoDB tables and private, versioned attachment storage.

![ContinuityOS production architecture by Ishan Mukherjee](./aws-architecture.svg)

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

## Security principles

- Enforce record-level authorization in backend handlers.
- Keep handover documents in private object storage.
- Use short-lived presigned URLs for authorized file access.
- Validate uploaded file type and size and treat uploaded content as untrusted.
- Treat AI output as untrusted suggestions and require human review before it becomes authoritative.
- Use fictional demonstration data.
- Never commit AWS access keys, session tokens, passwords, API keys or secret-bearing environment files.
- If a credential is exposed, revoke or rotate it. Deleting the file alone is insufficient.

## Project references

- [Interview and attachment API contract](docs/API_CONTRACT.md)
- [Soumain's succession handoff and integration notes](docs/SUCCESSION_HANDOFF.md)
- [Original Handover Vault design brief](SPEC.md)
- [SAM resource definitions](infra/template.yaml)

The architecture adapts Ishan Mukherjee's original Handover Vault diagram. The integrated backend test suite also adapts his authorization, attachment and AI interview cases from `2ba1c7e`.
