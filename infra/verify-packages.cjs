// Resolve from each built package, never from the backend development install.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { join, sep } = require("node:path");
const { createRequire } = require("node:module");
const { packages } = require("../backend/package-lock.json");
const expected = Object.entries(packages).filter(([key, pkg]) => key && !pkg.dev);
const stage = join(__dirname, ".cache/lambda");
const files = dir => fs.readdirSync(dir, { recursive: true })
  .filter(file => fs.statSync(join(dir, file)).isFile()).sort();
const compiled = files(join(stage, "dist"));
assert(compiled.every(file => file.endsWith(".js") && !file.endsWith("seedCli.js")));
assert.equal(process.versions.node.split(".")[0], "22");
const handlers = JSON.parse(fs.readFileSync(0, "utf8"));
for (const [dir, handler] of Object.entries(handlers)) {
  assert.deepEqual(fs.readdirSync(dir).sort(), ["dist", "node_modules", "package-lock.json", "package.json"]);
  assert.deepEqual(files(join(dir, "dist")), compiled);
  for (const file of compiled) {
    assert(fs.readFileSync(join(dir, "dist", file)).equals(fs.readFileSync(join(stage, "dist", file))), file);
  }
  for (const [key, pkg] of Object.entries(packages)) {
    if (!key) continue;
    const manifest = join(dir, key, "package.json");
    if (pkg.dev) assert(!fs.existsSync(manifest), key);
    else assert.equal(JSON.parse(fs.readFileSync(manifest)).version, pkg.version, key);
  }
  const local = createRequire(join(dir, "package.json"));
  for (const dep of Object.keys(packages[""].dependencies)) {
    assert(local.resolve(dep).startsWith(dir + sep), dep);
    local(dep);
  }
  const [file, symbol] = handler.split(".");
  assert.equal(typeof local("./" + file + ".js")[symbol], "function", handler);
}
console.log(Object.keys(handlers).length, "exports verified with", expected.length, "locked runtime packages each");
