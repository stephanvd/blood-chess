// Run with the pinned test dependencies described in bench/README.md.
const assert = require("node:assert/strict");
const {standard,deepSuite,buildWasm,buildNative,runNative} = require("./perft-tools.cjs");

const deep = process.argv.includes("--deep");
const suite = deep ? deepSuite : standard;
const fixtures = buildNative();
const cases = suite.map(c => ({...c,fen:fixtures[c.id]}));
const {count} = new WebAssembly.Instance(new WebAssembly.Module(buildWasm())).exports;
const leaves = cases.reduce((n,c) => n+c.nodes,0);
const warmup = 2, rounds = 7;

function report(name,times) {
  const ms = times.slice(warmup).sort((a,b) => a-b)[Math.floor(rounds/2)];
  console.log(`${name}: ${ms.toFixed(2)} ms median, ${(leaves/ms/1000).toFixed(2)} M leaves/s`);
}

function benchmarkNative(name,args) {
  const times = runNative(Array(warmup+rounds).fill(cases).flat(),args);
  report(name,Array.from({length:warmup+rounds},(_,i) =>
    times.slice(i*cases.length,(i+1)*cases.length).reduce((a,b) => a+b,0)));
}

benchmarkNative("Blood native (serial)",[]);
if (process.argv.includes("--cached")) benchmarkNative("Blood native (cached)",["--cached"]);
if (process.argv.includes("--parallel")) benchmarkNative("Blood native (pool)",["--parallel"]);

const engines = [["Blood WASM",c => Number(count(c.id,c.depth))]];
if (!deep) {
  const {Chess} = require("chess.js");
  const ops = require("chessops");
  engines.push(
    ["chessops",c => ops.debug.perft(ops.Chess.fromSetup(ops.fen.parseFen(c.fen).unwrap()).unwrap(),c.depth)],
    ["chess.js",c => new Chess(c.fen).perft(c.depth)]
  );
}
const samples = engines.map(() => []);
for (let i=0;i<warmup+rounds;i++) {
  for (let j=0;j<engines.length;j++) {
    const index = (i+j)%engines.length;
    const [name,run] = engines[index];
    const start = performance.now();
    const counts = cases.map(run);
    samples[index].push(performance.now()-start);
    assert.deepEqual(counts,cases.map(c => c.nodes),name);
  }
}
engines.forEach(([name],i) => report(name,samples[i]));
