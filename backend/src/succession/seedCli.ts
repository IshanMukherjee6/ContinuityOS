import { seedSuccessionData } from "./dynamoRepository";

async function main() {
  const region = process.env.AWS_REGION?.trim();
  const successionTable = process.env.SUCCESSION_TABLE?.trim();
  const handoversTable = process.env.HANDOVERS_TABLE?.trim();

  if (!region || !successionTable || !handoversTable) {
    console.error(
      "Missing required environment variables: AWS_REGION, SUCCESSION_TABLE, and HANDOVERS_TABLE must be set from the deployed SAM stack outputs."
    );
    process.exit(1);
  }

  const args = new Set(process.argv.slice(2));
  const includeSampleHandovers =
    args.has("--with-handovers") ||
    process.env.SEED_SAMPLE_HANDOVERS === "true";

  const cognitoSubs = {
    "aster-lina": process.env.COGNITO_SUB_LINA?.trim() || undefined,
    "aster-kai": process.env.COGNITO_SUB_KAI?.trim() || undefined,
    "aster-noor": process.env.COGNITO_SUB_NOOR?.trim() || undefined,
  };

  if (
    !cognitoSubs["aster-lina"] ||
    !cognitoSubs["aster-kai"] ||
    !cognitoSubs["aster-noor"]
  ) {
    console.error(
      "All three deployed Cognito sub mappings (COGNITO_SUB_LINA, COGNITO_SUB_KAI, COGNITO_SUB_NOOR) must be set."
    );
    process.exit(1);
  }

  const result = await seedSuccessionData({
    region,
    successionTable,
    handoversTable,
    cognitoSubs,
    includeSampleHandovers,
  });

  console.log("Succession seed completed (idempotent):", JSON.stringify(result));
}

main().catch(() => {
  console.error("Seed failed. Check deployment outputs, permissions and member bindings.");
  process.exit(1);
});
