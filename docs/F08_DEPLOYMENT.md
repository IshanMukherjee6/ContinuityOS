# F08 deployment runbook

F07 stops at local build and inspection. Run cloud steps only after explicit approval for this account, region, project, cost and retention window. Replace every angle-bracket placeholder. Use PowerShell from the integration root and stop on any failed command.

## Reproduce the offline package

Use Node 22 on PATH, npm and SAM CLI (tested with 1.175.0 on Windows). Install locked build tools with `npm.cmd --prefix backend ci` and `npm.cmd --prefix frontend ci` if needed. For disconnected builds use a populated npm cache and set `$env:npm_config_offline='true'`. Use a credential-free shell.

```powershell
$env:Path = "C:\Program Files\Amazon\AWSSAMCLI\bin;" + $env:Path
$env:SAM_CLI_TELEMETRY = '0'
$env:AWS_EC2_METADATA_DISABLED = 'true'
$env:AWS_DEFAULT_REGION = 'us-east-1' # validation only
node infra/stage.mjs
sam validate --template-file infra/template.yaml
sam validate --lint --template-file infra/template.yaml
sam build --template-file infra/template.yaml
& 'C:\Program Files\Amazon\AWSSAMCLI\runtime\python.exe' infra/verify.py
```

Always restage after source or lockfile changes. The compiler writes fresh CommonJS to an ignored directory without the seed CLI. SAM runs [npm ci](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-using-build.html) on the production subset of the v3 lock. The verifier translates in memory with a dummy code location and loads all built handlers without invoking them. Keep the entire .aws-sam/build directory together. Windows checks leave Linux execution unverified. Repeat in a matching Linux build environment if native dependencies appear.

## Approval gates and hosting

1. Record account-owner and competition-organiser permission, allowed services, region, availability deadline and cleanup owner. Check account plan, credits, expiry, exclusions, budget alerts and expected usage. Zero charges cannot be guaranteed. Include requests, data transfer, hosting, build artifacts, seven-day logs, all S3 versions and AI tokens.
2. Confirm regional availability and quotas for HTTP API, Cognito email invitations, Lambda Node 22, DynamoDB indexes, S3, CloudWatch Logs, CloudFormation, IAM and Amplify. Review 16 functions at 256 MB, 15 seconds (AI 30), 5 requests/s burst 10 (each AI route 1/s burst 2). Throttles do not cap spend.
3. Use MFA and temporary named profiles in a fresh shell. Verify account and role with `aws sts get-caller-identity --profile $profile` for each identity. Scope deployment to stack management, artifact storage, listed services and creation/pass of project roles. Separate hosting, user administration and seed permissions. Avoid persistent keys.
4. With hosting approval, create a manual Amplify Hosting app and branch using a harmless placeholder index.html ZIP. Record and approve the assigned HTTPS origin without path or trailing slash before SAM deployment. Keep this branch for release. See [Amplify manual deployment](https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html).
5. Leave DevelopmentOrigin and BedrockModelId empty for the initial stack. Only enable an approved local origin on a development stack. For AI, first verify access, pricing, token limits and direct regional on-demand Anthropic Messages compatibility for both handlers. A model requiring an inference profile needs a separate design review. No provisioned throughput.

## Deploy and retrieve outputs

For a new stack, review the SAM-managed artifact bucket creation separately. Inspect the change set, IAM grants, CORS and replacements before confirming. On updates explicitly review retained parameters.

```powershell
$profile = '<deployment-profile>'
$region = '<approved-region>'
$stack = '<project-stack>'
$origin = '<approved-https-origin>'
sam deploy --template-file .aws-sam/build/template.yaml --stack-name $stack --region $region --profile $profile --capabilities CAPABILITY_IAM --resolve-s3 --s3-prefix $stack --confirm-changeset --tags Project=ContinuityOS --parameter-overrides "FrontendOrigin=$origin"
$rows = aws cloudformation describe-stacks --stack-name $stack --region $region --profile $profile --query 'Stacks[0].Outputs' --output json | ConvertFrom-Json
$out = @{}
foreach ($row in $rows) { $out[$row.OutputKey] = $row.OutputValue }
if ($out.Count -ne 7 -or $out.DeploymentRegion -ne $region) { throw 'Check stack outputs' }
$env:AWS_REGION = $out.DeploymentRegion
$env:HANDOVERS_TABLE = $out.HandoversTableName
$env:SUCCESSION_TABLE = $out.SuccessionTableName
$bucket = $out.AttachmentsBucketName
```

## Fictional users and separate seed approval

Use three distinct operator-controlled email aliases. Check invitation delivery and complete the new-password challenge privately on first sign-in. Never record passwords, tokens or signed URLs.

```powershell
$admin = '<user-admin-profile>'
$emails = @{ LINA='<lina-email>'; KAI='<kai-email>'; NOOR='<noor-email>' }
$seen = @()
foreach ($person in $emails.Keys) {
  $email = $emails[$person]
  aws cognito-idp admin-create-user --profile $admin --region $region --user-pool-id $out.UserPoolId --username $email --user-attributes "Name=email,Value=$email" --desired-delivery-medium EMAIL --no-cli-pager
  if ($LASTEXITCODE) { throw 'Check user creation before continuing' }
  $sub = aws cognito-idp admin-get-user --profile $admin --region $region --user-pool-id $out.UserPoolId --username $email --query "UserAttributes[?Name=='sub'].Value | [0]" --output text
  if ($LASTEXITCODE -or $sub -notmatch '^[0-9a-f-]{36}$' -or $seen -contains $sub) { throw 'Check subject mapping' }
  $seen += $sub
  Set-Item -Path "Env:COGNITO_SUB_$person" -Value $sub
}
```

Verify the three bindings and table names against the approved stack. Grant the temporary seed role UpdateItem and PutItem on SuccessionTable and PutItem on HandoversTable only for approved samples. Review [transaction permissions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html). Run once after explicit seed and sample approval. Omit `--with-handovers` for membership and requirements only.

```powershell
$env:AWS_PROFILE = '<seed-profile>'
$env:SEED_SAMPLE_HANDOVERS = 'false'
npm.cmd --prefix backend run build
if ($LASTEXITCODE) { throw 'Build failed' }
node backend/dist/succession/seedCli.js
```

The seed command above creates only the approved membership and requirement records. Add `--with-handovers` only when sample handovers have been separately approved and the operator intends to create them.

## Publish to the same branch

In the same session after seeding, remove the seed profile and use only public stack settings for Vite.

```powershell
Remove-Item Env:AWS_PROFILE
$env:VITE_API_BASE_URL = $out.ApiUrl
$env:VITE_COGNITO_USER_POOL_ID = $out.UserPoolId
$env:VITE_COGNITO_CLIENT_ID = $out.UserPoolClientId
$env:VITE_USE_MOCKS = 'false'
npm.cmd --prefix frontend run build
if ($LASTEXITCODE) { throw 'Build failed' }
Compress-Archive -Path frontend/dist/* -DestinationPath .aws-sam/frontend.zip -Force
```

Upload that ZIP in Amplify manual deployment with index.html at archive root. Confirm the approved origin is unchanged and test direct navigation and refresh.

## Live acceptance and cleanup

- Confirm SRP login, refresh, sign-out, rejected missing/ID tokens, unapproved origins, nonmembers and wrong-owner edits. Check for unexpected IAM errors without logging sensitive data.
- Record readiness, debt and simulation inputs. Have Lina link and edit a missing requirement, share with Kai and have Kai acknowledge. After index propagation, compare acknowledged weight, debt and the identical simulation. Verify the dependency changes and unrelated responsibility risks remain.
- After versioning propagates, verify pending upload, direct PUT without a bearer token, metadata check, idempotent verification and authorised version-specific download. Reject unverified files and confirm later uploads cannot change the verified version.
- Test manual editing with AI unavailable. Only with separate invocation approval test an enabled model, owner-only draft interview, explicit acceptance, summary and throttling. Check mobile navigation and live mode without fallback.
- After the agreed availability period and deletion approval, inventory the specific stack and hosting branch. Stop traffic, revoke demo access, abort outstanding multipart uploads and empty all versions and delete markers in the identified project bucket. Delete the project stack and dedicated hosting resources. Verify removal of tables, pool, logs, roles and bucket. Remove only this project's artifact prefix in shared storage. Check residual resources, billing and temporary permissions.
