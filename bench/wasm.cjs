// Isolate the same seven short fixtures from the JS engines' garbage collection.
// Compare the old releases with both size and speed builds of today's source.
const {execFileSync} = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright-core");
const {buildWasm} = require("../tests/perft-tools.cjs");
const cases = require("./runs/short.json").cases;

function measure({bytes, cases}) {
  const wasm = Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
  const {count} = new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
  const times = [];
  for (let i=0; i<95; i++) {
    const start = performance.now();
    for (const c of cases) {
      if (Number(count(c.id,c.depth)) !== c.nodes) throw Error("Bad count for fixture "+c.id);
    }
    times.push(Math.round(1e6*(performance.now()-start)));
  }
  return times;
}

function previous(revision) {
  const cwd = fs.mkdtempSync(path.resolve("target","wasm-history-"));
  try {
    const archive = execFileSync("git",["archive",revision,"pkg/chess","tests/perft"]);
    execFileSync("tar",["-xf","-"],{cwd,input:archive});
    fs.writeFileSync(path.join(cwd,"workspace.blood"),
      'Workspace { toolchain: "0.0.28", members: ["pkg/chess","tests/perft"] }\n');
    const linker = process.env.BLOOD_WASM_LD || execFileSync("clang",["-print-prog-name=wasm-ld"],{encoding:"utf8"}).trim();
    execFileSync("blood",["build","browser_perft.count","-o","count.wasm","--emit","cdylib",
      "--target","wasm32-unknown-unknown","--opt","z","--lto","full"],
      {cwd,env:{...process.env,BLOOD_WASM_LD:linker}});
    return fs.readFileSync(path.join(cwd,"count.wasm"));
  } finally { fs.rmSync(cwd,{recursive:true,force:true}); }
}

async function main(){
  const builds = {
    "January (-Oz)":previous("5a3485e"),
    "February (-Oz)":previous("3c687cc"),
    "Current (-Oz)":buildWasm("z"),
    "Current (-O2)":buildWasm()
  };
  const out = {cases, warmups:32, rounds:63, node:process.version, builds:{}};
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium"});
  try {
    out.chromium = browser.version();
    for (const [label,buf] of Object.entries(builds)) {
      const input = {bytes:buf.toString("base64"),cases};
      const node = JSON.parse(execFileSync(process.execPath,[__filename,"--node"],{input:JSON.stringify(input)}));
      const page = await browser.newPage();
      const chrome = await page.evaluate(measure,input);
      await page.close();
      out.builds[label] = {bytes:buf.length, node, chromium:chrome};
    }
  } finally { await browser.close(); }
  fs.writeFileSync(process.argv[2], JSON.stringify(out,null,1)+"\n");
}

if (process.argv[2]==="--node") {
  process.stdout.write(JSON.stringify(measure(JSON.parse(fs.readFileSync(0,"utf8")))));
} else main().catch(err=>{console.error(err);process.exitCode=1;});
