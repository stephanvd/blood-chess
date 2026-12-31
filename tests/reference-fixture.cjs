// Download test data only on demand. No upstream corpus ships with blood-chess.
const {execFileSync} = require("node:child_process");
const {createHash} = require("node:crypto");
const {mkdirSync,readFileSync,writeFileSync,existsSync} = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const dir = path.resolve(__dirname,"../target/reference");
module.exports = function fixture(name,url,hash) {
  mkdirSync(dir,{recursive:true});
  const file = path.join(dir,name);
  const cached = existsSync(file);
  const bytes = cached ? readFileSync(file) : execFileSync("curl",["-fsSL",url],{maxBuffer:8<<20});
  assert.equal(createHash("sha256").update(bytes).digest("hex"),hash,file);
  if (!cached) writeFileSync(file,bytes);
  return bytes.toString("utf8");
};
