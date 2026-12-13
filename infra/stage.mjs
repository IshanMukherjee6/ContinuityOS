// Compile into an isolated npm project. SAM installs production dependencies from its lockfile.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("../backend/", import.meta.url));
const cache = fileURLToPath(new URL("./.cache/", import.meta.url));
mkdirSync(cache, { recursive: true });
const next = mkdtempSync(join(cache, "compile-"));
const stage = join(cache, "lambda");
execFileSync(process.execPath, [
  join(backend, "node_modules/typescript/bin/tsc"), "--project", backend,
  "--outDir", join(next, "dist"), "--sourceMap", "false", "--noEmitOnError",
], { stdio: "inherit" });
unlinkSync(join(next, "dist/succession/seedCli.js"));
// SAM's npm ci may include dev tools. Keep the locked runtime graph and integrity hashes.
const manifest = JSON.parse(readFileSync(join(backend, "package.json")));
const lock = JSON.parse(readFileSync(join(backend, "package-lock.json")));
if (lock.lockfileVersion !== 3) throw new Error("Review runtime filtering for this npm lockfile format");
delete manifest.devDependencies;
delete manifest.scripts;
delete lock.packages[""].devDependencies;
for (const [key, pkg] of Object.entries(lock.packages)) {
  if (pkg.dev) delete lock.packages[key];
}
writeFileSync(join(next, "package.json"), JSON.stringify(manifest, null, 2));
writeFileSync(join(next, "package-lock.json"), JSON.stringify(lock, null, 2));
// Keep the previous generated stage out of the new CodeUri, including any stale JS.
if (existsSync(stage)) renameSync(stage, join(cache, "previous-" + Date.now()));
renameSync(next, stage);
console.log("Staged compiled Lambda code and npm manifests at", stage);
