// Inspect manifests and the browser distribution. Never emit a matching value.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const read = (file) => readFileSync(file, "utf8");
const json = (file) => JSON.parse(read(".next/" + file + ".json"));
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const routes = json("routes-manifest");
const actions = json("server/server-reference-manifest");
const pages = Object.values(json("app-path-routes-manifest"));
const middleware = json("server/middleware-manifest");
assert.deepEqual(Object.values(routes.rewrites).flat(), []);
assert.deepEqual(actions.node, {});
assert.deepEqual(actions.edge, {});
assert.deepEqual(middleware.middleware, {});
assert.deepEqual(middleware.functions, {});
assert.deepEqual(
  pages.filter((p) => /^\/api\b/.test(p)),
  [],
);
assert.deepEqual(json("images-manifest").images.remotePatterns, []);
const keys =
  /(?:BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|gh[pousr]_[a-zA-Z0-9]{36}|sk_live_[\da-zA-Z]{20,}|(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"']+)/i;
const external =
  /(?:digitalocean(?:spaces)?\.com|ondigitalocean\.app|(?:https?|wss?):\/\/(?:[a-z.-]*jiffit\.|maps\.googleapis\.com)|NEXT_PUBLIC_(API|SOCKET|GOOGLE)|socket\.io-client)/i;
const assets = readdirSync(".next/static", { recursive: true }).filter((s) => /\.(js|css|map)$/.test(s));
assert.ok(assets.length > 0);
for (const path of assets) {
  const source = read(".next/static/" + path);
  assert.ok(!keys.test(source), "Review asset " + path);
  assert.ok(!external.test(source), "Unexpected provider marker in " + path);
}
// An extracted source package has no repository. Never inherit a parent repository's index.
function sourceFiles(directory = "") {
  return readdirSync(directory || ".", { withFileTypes: true }).flatMap((entry) => {
    const path = directory + entry.name;
    if (!directory && ["node_modules", ".next", ".local-backup", "test-results", ".vercel"].includes(path))
      return [];
    assert.ok(!entry.isSymbolicLink(), path);
    return entry.isDirectory() ? sourceFiles(path + "/") : [path];
  });
}
const tracked = existsSync(".git")
  ? git("ls-files", "-co", "--exclude-standard", "-z").split("\0").filter(Boolean)
  : sourceFiles().filter((f) => f !== ".env.local");
for (const f of tracked) {
  if (f === ".env.example") continue;
  assert.ok(
    !/(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.local-backup|\.vercel)(?:$|\/)|\.(?:key|pem|p12|pfx|jks)$/.test(f),
    f,
  );
  if (/\.(?:[cm]?[jt]sx?|md|json|html|csv|css|svg)$/.test(f))
    assert.ok(!keys.test(read(f)), "Review file " + f);
}
assert.deepEqual(
  read(".env.example")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#")),
  ["NEXT_PUBLIC_APP_MODE=demo", "NEXT_TELEMETRY_DISABLED=1"],
);
assert.ok(
  readdirSync(".next/server/chunks", { recursive: true }).some(
    (f) => f.endsWith(".js") && read(".next/server/chunks/" + f).includes("serveflow.demo.node-guard"),
  ),
);
const summary = {
  build: read(".next/BUILD_ID").trim(),
  scriptsAndStyles: assets.length,
  credentialPatternMatches: 0,
  browserProviderMarkers: 0,
  apiRoutes: 0,
  serverActions: 0,
  rewrites: 0,
  middleware: 0,
  remoteImagePatterns: 0,
  bundledNodeGuard: true,
};
mkdirSync("test-results", { recursive: true });
writeFileSync("test-results/distribution.json", JSON.stringify(summary, null, 2) + "\n");
console.log("PASS", summary);
