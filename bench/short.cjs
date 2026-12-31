// The shorter seven cases keep the JavaScript comparison practical.
const {standard,buildNative,buildWasm,runNative} = require("../tests/perft-tools.cjs");
const {Chess} = require("chess.js");
const ops = require("chessops");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const fixtures = buildNative();
const cases = standard.map(c => ({...c,fen:fixtures[c.id]}));
const {count} = new WebAssembly.Instance(new WebAssembly.Module(buildWasm())).exports;
const programs = {
  "Blood native":null,
  "Blood Wasm":c => Number(count(c.id,c.depth)),
  "chessops":c => ops.debug.perft(ops.Chess.fromSetup(ops.fen.parseFen(c.fen).unwrap()).unwrap(),c.depth),
  "chess.js":c => new Chess(c.fen).perft(c.depth)
};
const names = Object.keys(programs);
const samples_ns = Object.fromEntries(names.map(name=>[name,[]]));
for (let i=0;i<9;i++) {
  for (let j=0;j<names.length;j++) {
    const name=names[(i+j)%names.length], run=programs[name];
    const ns = run ? cases.map(c=>{
      const start = process.hrtime.bigint();
      const nodes = run(c);
      const delta = Number(process.hrtime.bigint()-start);
      assert.equal(nodes,c.nodes);
      return delta;
    }) : runNative(cases).map(ms=>Math.round(ms*1e6));
    if (i>=2) samples_ns[name].push(ns);
  }
}
fs.writeFileSync(process.argv[2],JSON.stringify({cases,warmups:2,rounds:7,samples_ns},null,1)+"\n");
