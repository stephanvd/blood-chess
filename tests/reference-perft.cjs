const assert = require("node:assert/strict");
const fixture = require("./reference-fixture.cjs");
const {buildNative,runNative} = require("./perft-tools.cjs");

const rev = "08451dd1e0f03e5ac7c32e68769c02309a60fa72";
function readSuite(name,hash) {
  return fixture(name+".perft",`https://raw.githubusercontent.com/niklasf/shakmaty/${rev}/shakmaty/tests/${name}.perft`,hash);
}

function verify(name,hash,limit,expected) {
  const cases = [];
  let id,fen;
  for (const line of readSuite(name,hash).split("\n")) {
    const [key,a,b] = line.split(" ");
    if (key === "id") id = a;
    if (key === "epd") fen = line.slice(4)+" 0 1";
    if (key !== "perft" || Number(b) > limit) continue;
    // Chess960 castling layouts and a deliberately overfull board.
    if (/^(xfen-|two-knight-checkers|hside-rook-|asymmetrical-and-king-on-h|max-legals-too-much-material)/.test(id)) continue;
    cases.push({id,fen,depth:Number(a),nodes:Number(b)});
  }
  assert.equal(cases.length,expected,name+" case count");
  runNative(cases,["--verify"]);
  const moves = cases.filter(c => c.depth === 1).reduce((sum,c) => sum+c.nodes,0);
  console.log(`${name} checked ${moves} SAN and UCI round trips`);
  console.log(`${name} passed ${cases.length} counts from ${new Set(cases.map(c=>c.id)).size} position records`);
}

const fixtures = buildNative();
verify("tricky","91aac9eb8906a2b964d57c40b9b19e745093cb5ef04dc92eeb7dd287676c248a",100000,54);
verify("random","8f7aee8acaa2a988cc117befceb7c0d8d3304fa5749861d561ba95fceb1fecdd",10000,16258);
// The fourth Stockfish position is the color-reversed counterpart of chess.js #4.
const stockfish = [
  [fixtures[0],7,3195901860],
  [fixtures[1],5,193690690],
  [fixtures[2],7,178633661],
  ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",6,706045033],
  [fixtures[4],5,89941194],
  [fixtures[5],5,164075551],
  ["r7/4p3/5p1q/3P4/4pQ2/4pP2/6pp/R3K1kr w Q - 1 3",5,11609488]
];
for (const [i,[fen,depth,nodes]] of stockfish.entries()) {
  if (i !== 6 && !process.argv.includes("--deep")) continue;
  const id = "Stockfish "+(i+1);
  const cases = [{id,fen,depth,nodes}];
  runNative(cases);
  if (process.argv.includes("--cached")) runNative(cases,["--cached"]);
  if (process.argv.includes("--parallel")) runNative(cases,["--parallel"]);
  console.log(`${id} passed depth ${depth}, ${nodes} leaves`);
}
