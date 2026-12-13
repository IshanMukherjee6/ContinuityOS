import { seedSuccessionData } from "./dynamoRepository";

async function main() {
  const args = new Set(process.argv.slice(2));
  const includeSampleHandovers =
    args.has("--with-handovers") ||
    process.env.SEED_SAMPLE_HANDOVERS === "true";

  const cognitoSubs = {
    "aster-lina": process.env.COGNITO_SUB_LINA?.trim() || undefined,
    "aster-kai": process.env.COGNITO_SUB_KAI?.trim() || undefined,
    "aster-noor": process.env.COGNITO_SUB_NOOR?.trim() || undefined,
  };

  const result = await seedSuccessionData({
    cognitoSubs,
    includeSampleHandovers,
  });

  console.log("Succession seed completed (idempotent):", JSON.stringify(result));
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
