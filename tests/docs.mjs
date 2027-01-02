import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = file => readFileSync(path.join(root, file), "utf8");
const blocks = (file, language) =>
  [...read(file).matchAll(new RegExp("^```" + language + "\\n([\\s\\S]*?)^```", "gm"))].map(m => m[1]);

const reference = read("docs/API.md");
const sources = ["pkg/chess", "pkg/chess_parallel"].flatMap(dir =>
  readdirSync(path.join(root, dir)).filter(f => f.endsWith(".blood") && !f.endsWith("_tests.blood")).map(f => path.join(dir, f)));
const names = sources.flatMap(file =>
  [...read(file).matchAll(/^pub (?:fn|struct|enum|const) (?:\w+\.)?(\w+)/gm)].map(m => m[1]));
const missing = [...new Set(names)].filter(name => !new RegExp(`\\b${name}\\b`).test(reference));
assert.deepEqual(missing, [], "public names missing from docs/API.md");

const guides = ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "NOTICE.md", "docs/getting-started.md", "docs/API.md", "docs/article.md", "bench/README.md", "js/README.md"];
for (const file of guides) {
  for (const [, target] of read(file).matchAll(/\]\((?!https?:|#)([^)#\s]+)[^)]*\)/g)) {
    assert.ok(existsSync(path.join(root, path.dirname(file), target)), `${file} links to missing ${target}`);
  }
}

const dir = mkdtempSync(path.join(tmpdir(), "blood-chess-docs-"));
try {
  cpSync(path.join(root, "pkg"), path.join(dir, "pkg"), { recursive: true });
  mkdirSync(path.join(dir, "demo"));
  writeFileSync(path.join(dir, "workspace.blood"), 'Workspace { members: ["pkg/chess", "pkg/chess_parallel", "demo"] }\n');
  writeFileSync(path.join(dir, "demo/package.blood"), `Package {
    name: "chess_demo"
    entry: "chess_demo.main"
    deps: [Dep { name: "chess" }, Dep { name: "chess_parallel", caps: [.Scheduler] }]
}
`);
  const guide = blocks("docs/getting-started.md", "blood");
  const snippets = [...guide, ...blocks("README.md", "blood"), ...blocks("docs/API.md", "blood")];
  assert.ok(snippets.length >= 9);
  writeFileSync(path.join(dir, "demo/main.blood"), snippets.join("\n"));
  const run = (...args) => execFileSync("blood", args, { cwd: dir, encoding: "utf8" });
  run("check");
  const tests = run("test", "chess_demo");
  assert.match(tests, new RegExp(`passed=${snippets.length - 1} failed=0`), tests);
  assert.equal(run("run", "chess_demo.main").trim(), blocks("docs/getting-started.md", "text")[0].trim());
  console.log(`ok: ${snippets.length} snippets, ${new Set(names).size} public names, ${guides.length} documents`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
