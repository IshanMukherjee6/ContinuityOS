"""Check the built SAM tree and translate it locally. Run with SAM CLI's Python."""
import json
import subprocess
import sys
from collections import Counter
from pathlib import Path

from samcli.yamlhelper import yaml_parse
from samtranslator.translator.transform import transform


class OfflinePolicies:
    def load(self):
        return {}


if not __debug__:
    sys.exit("Run without Python optimization so all assertions execute")
root = Path(__file__).resolve().parents[1]
build = root / ".aws-sam/build"
template = yaml_parse((build / "template.yaml").read_text(encoding="utf-8"))
packages = {}
for name, resource in template["Resources"].items():
    if resource["Type"] == "AWS::Serverless::Function":
        props = resource["Properties"]
        package = (build / props["CodeUri"]).resolve()
        assert package.is_relative_to(build) and package.is_dir(), package
        packages[name] = str(package)
        # The translator expects S3 syntax. Substitute only in memory, never upload.
        props["CodeUri"] = "s3://offline.invalid/placeholder.zip"

expanded = transform(template, {"FrontendOrigin": "https://offline.invalid"}, OfflinePolicies())
resources = expanded["Resources"]
print(Counter(r["Type"] for r in resources.values()))
assert expanded["Parameters"]["BedrockModelId"]["Default"] == ""
assert set(expanded["Outputs"]) == {
    "ApiUrl", "UserPoolId", "UserPoolClientId", "AttachmentsBucketName",
    "DeploymentRegion", "HandoversTableName", "SuccessionTableName",
}
assert resources["AttachmentsBucket"]["Properties"]["VersioningConfiguration"]["Status"] == "Enabled"
assert [k["AttributeName"] for k in resources["SuccessionTable"]["Properties"]["KeySchema"]] == ["PK", "SK"]
indexes = {i["IndexName"]: i for i in resources["HandoversTable"]["Properties"]["GlobalSecondaryIndexes"]}
assert set(indexes) == {"OrganisationIndex", "StatusIndex", "SenderIndex"}
index = indexes["OrganisationIndex"]
assert index["KeySchema"] == [{"AttributeName": "organisation_id", "KeyType": "HASH"}]
assert index["Projection"] == {"ProjectionType": "INCLUDE", "NonKeyAttributes": ["status", "acknowledged_at", "requirement_ids"]}

body = resources["HttpApi"]["Properties"]["Body"]
jwt = body["components"]["securitySchemes"]["CognitoJwtAuthorizer"]["x-amazon-apigateway-authorizer"]
assert jwt["type"] == "jwt" and jwt["jwtConfiguration"]["audience"] == [{"Ref": "UserPoolClient"}]
assert "${UserPool}" in jwt["jwtConfiguration"]["issuer"]["Fn::Sub"]
paths = body["paths"]
routes = {
    "POST /handovers": "createHandover",
    "GET /handovers": "listHandovers",
    "GET /handovers/{handoverId}": "getHandover",
    "PATCH /handovers/{handoverId}": "updateHandover",
    "POST /handovers/{handoverId}/share": "shareHandover",
    "POST /handovers/{handoverId}/acknowledge": "acknowledgeHandover",
    "POST /handovers/{handoverId}/archive": "archiveHandover",
    "POST /handovers/{handoverId}/attachments": "createAttachmentUpload",
    "GET /handovers/{handoverId}/attachments/{attachmentId}": "getAttachmentDownload",
    "POST /handovers/{handoverId}/attachments/{attachmentId}/verify": "verifyAttachmentUpload",
    "POST /handovers/{handoverId}/ai-summary": "generateAiSummary",
    "POST /handovers/{handoverId}/ai-interview": "aiExitInterview",
    "GET /readiness": "getReadiness",
    "GET /requirements": "getRequirements",
    "GET /simulator/context": "getSimulatorContext",
    "POST /simulator/run": "runGraduationSimulation",
}
assert len(packages) == len(routes) == sum(map(len, paths.values()))
handlers = {}
for route, operation in routes.items():
    method, path = route.split()
    endpoint = paths[path][method.lower()]
    name = operation[0].upper() + operation[1:] + "Function"
    assert endpoint["security"] == [{"CognitoJwtAuthorizer": ["aws.cognito.signin.user.admin"]}], route
    assert name + ".Arn}" in endpoint["x-amazon-apigateway-integration"]["uri"]["Fn::Sub"]
    fn = resources[name]["Properties"]
    assert fn["Runtime"] == "nodejs22.x" and fn["Handler"].endswith("." + operation + "Handler")
    env = fn["Environment"]["Variables"]
    assert env["SUCCESSION_TABLE"] == {"Ref": "SuccessionTable"}
    assert env["HANDOVERS_TABLE"] == {"Ref": "HandoversTable"}
    expected = {"SUCCESSION_TABLE": "SuccessionTable", "HANDOVERS_TABLE": "HandoversTable"}
    if operation in {"createHandover", "getHandover", "updateHandover", "shareHandover",
                     "acknowledgeHandover", "archiveHandover", "verifyAttachmentUpload"}:
        expected["ACTIVITY_TABLE"] = "ActivityTable"
    if "Attachment" in operation or operation == "getHandover":
        expected["ATTACHMENTS_TABLE"] = "AttachmentsTable"
    if "Attachment" in operation:
        expected["ATTACHMENTS_BUCKET"] = "AttachmentsBucket"
    for key, target in expected.items():
        assert target in resources and env[key] == {"Ref": target}, (name, key)
    role = resources[fn["Role"]["Fn::GetAtt"][0]]["Properties"]
    statements = role["Policies"][0]["PolicyDocument"]["Statement"]
    assert {"Effect": "Allow", "Action": "dynamodb:Query",
            "Resource": {"Fn::GetAtt": ["SuccessionTable", "Arn"]}} in statements
    grants = json.dumps(statements)
    assert "dynamodb:Scan" not in grants and "dynamodb:*" not in grants
    assert ("OrganisationIndex" in grants) == (operation in {"getReadiness", "getRequirements", "runGraduationSimulation"})
    if operation == "getSimulatorContext":
        assert len(statements) == 1
    if operation in {"aiExitInterview", "generateAiSummary"}:
        assert env["BEDROCK_MODEL_ID"]["Fn::If"] == ["EnableBedrock", {"Ref": "BedrockModelId"}, "disabled"]
        condition, grant, disabled = statements[-1]["Fn::If"]
        assert condition == "EnableBedrock" and disabled == {"Ref": "AWS::NoValue"}
        assert grant["Action"] == "bedrock:InvokeModel"
        assert grant["Resource"]["Fn::Sub"] == "arn:${AWS::Partition}:bedrock:${AWS::Region}::foundation-model/${BedrockModelId}"
    else:
        assert "bedrock:" not in grants
    if operation == "verifyAttachmentUpload":
        assert all(action in grants for action in ["ConditionCheckItem", "GetItem", "UpdateItem", "PutItem", "s3:GetObject"])
    if operation == "getAttachmentDownload":
        assert "s3:GetObjectVersion" in grants
    if operation == "createAttachmentUpload":
        assert "s3:PutObject" in grants
    handlers[packages[name]] = fn["Handler"]
    print(route, fn["Handler"])

assert len(handlers) == 16
subprocess.run(["node", str(root / "infra/verify-packages.cjs")], input=json.dumps(handlers), text=True, check=True)
