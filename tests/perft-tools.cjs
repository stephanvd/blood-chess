const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {mkdirSync,readFileSync} = require("node:fs");
const path = require("node:path");

const cwd = path.resolve(__dirname,"..");
const target = path.join(cwd,"target");
const binary = path.join(target,"perft-native");
mkdirSync(target,{recursive:true});

// Standard chess.js suite, in upstream order. IDs index the Blood fixtures.
const standard = [
  [4,197281],[3,97862],[4,43238],[4,422333],[3,62379],[3,89890],[3,23509]
].map(([depth,nodes],id) => ({id,depth,nodes}));

// Same FENs as the short suite. Cross-checked with Stockfish and Ethereal.
const deepSuite = [
  [5,4865609],[4,4085603],[6,11030083],[5,15833292],[4,2103487],[4,3894594],[5,20097699]
].map(([depth,nodes],id) => ({id,depth,nodes}));

function buildWasm(opt="2") {
  const linker = process.env.BLOOD_WASM_LD || execFileSync("clang",["-print-prog-name=wasm-ld"],{encoding:"utf8"}).trim();
  const file = path.join(target,"perft.wasm");
  execFileSync("blood",["build","browser_perft.count","-o",file,"--emit","cdylib",
    "--target","wasm32-unknown-unknown","--opt",opt,"--lto","full"],
    {cwd,env:{...process.env,BLOOD_WASM_LD:linker}});
  return readFileSync(file);
}

function buildNative() {
  execFileSync("blood",["build","browser_perft.main","--release","-o",binary],{cwd});
  return execFileSync(binary,["--fixtures"],{encoding:"utf8"}).trim().split("\n");
}

function runNative(cases,args = [],program = binary) {
  const input = cases.map(c => c.depth+" "+c.fen).join("\n")+"\n";
  const output = execFileSync(program,args,{input,encoding:"utf8"}).trim().split("\n");
  assert.equal(output.length,cases.length);
  return output.map((line,i) => {
    const [nodes,ns] = line.split(" ").map(Number);
    const c = cases[i];
    assert.equal(nodes,c.nodes,`${program} ${c.label ?? c.id} depth ${c.depth} at ${c.fen} returned ${line}, expected ${c.nodes}`);
    assert.ok(Number.isSafeInteger(ns) && ns > 0,`Invalid timing from ${program} for ${c.fen}`);
    return ns/1e6;
  });
}
module.exports = {standard,deepSuite,buildWasm,buildNative,runNative};
