const {Chess} = require("chess.js");
const {execFileSync} = require("node:child_process");
const assert = require("node:assert/strict");
const fixture = require("./reference-fixture.cjs");
const source = fixture("kasparov-deep-blue-1997.pgn",
  "https://raw.githubusercontent.com/niklasf/python-chess/19255be404dfd66c6d34e0b9a597104caba2991c/data/pgn/kasparov-deep-blue-1997.pgn",
  "220baed5c5b820b1ee054b72734c1af9c2b75d87c8a9448701dadbe08ef8e877");
let plies = 0;
const games = source.split(/\n(?=\[Event ")/).map(text => {
  const board = new Chess();
  board.loadPgn(text);
  const moves = board.history({verbose:true});
  plies += moves.length;
  const fen = board.fen().split(" ");
  const last = moves.at(-1);
  if (last.isBigPawn()) fen[3] = last.to[0]+(last.color === "w" ? "3" : "6");
  return [moves.map(m=>m.san).join(" "),moves.map(m=>m.lan).join(" "),fen.join(" ")].join("|");
});
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const rounds = 55;
const input = (games.join("\n")+"\n").repeat(rounds);
const labels = ["SAN replay","UCI replay","PGN import"];

function sample(binary) {
  const output = execFileSync(binary,[],{input,encoding:"utf8"});
  const rows = output.trim().split("\n").map(row => row.split(" ").map(Number));
  assert.equal(rows.length,games.length*rounds);
  return labels.map((_,j) => {
    const times = [];
    for (let i=5*games.length;i<rows.length;i+=games.length)
      times.push(rows.slice(i,i+games.length).reduce((sum,r)=>sum+r[j],0));
    times.sort((a,b)=>a-b);
    return (times[24]+times[25])/2000;
  });
}

// Use today's driver on both versions. Only the chess package varies.
const revision = process.argv[2];
const dir = fs.mkdtempSync(path.join(os.tmpdir(),"blood-chess-notation-"));
try {
  const versions = revision ? [revision,"working tree"] : ["working tree"];
  const samples = versions.map((name,i) => {
    const cwd = path.join(dir,String(i));
    fs.mkdirSync(cwd);
    fs.cpSync("tests/notation",path.join(cwd,"tests/notation"),{recursive:true});
    const toolchain = fs.readFileSync("workspace.blood","utf8").match(/toolchain: "[^"]+"/)[0];
    fs.writeFileSync(path.join(cwd,"workspace.blood"),`Workspace { ${toolchain}, members: ["pkg/chess","tests/notation"] }\n`);
    if (name === "working tree") fs.cpSync("pkg/chess",path.join(cwd,"pkg/chess"),{recursive:true});
    else {
      const commit = execFileSync("git",["rev-parse","--verify","--end-of-options",name+"^{commit}"],{encoding:"utf8"}).trim();
      const archive = execFileSync("git",["archive",commit,"pkg/chess"]);
      execFileSync("tar",["-xf","-"],{input:archive,cwd});
    }
    const binary = path.join(cwd,"notation");
    execFileSync("blood",["build","notation_bench.main","--release","-o",binary],{cwd});
    return {name,binary,runs:[]};
  });
  for (let round=0;round<5;round++) {
    const order = round % 2 ? [...samples].reverse() : samples;
    for (const version of order) version.runs.push(sample(version.binary));
  }
  console.log(`${games.length} Kasparov–Deep Blue games, ${plies} plies, native release`);
  for (const {name,runs} of samples) {
    console.log(name);
    for (const [j,label] of labels.entries()) {
      const times = runs.map(run => run[j]).sort((a,b) => a-b);
      console.log(`${label} median ${times[2].toFixed(1)} µs (range ${times[0].toFixed(1)}–${times[4].toFixed(1)})`);
    }
  }
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
