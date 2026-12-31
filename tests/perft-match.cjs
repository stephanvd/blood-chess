// Compare serial perft programs on identical inputs. See bench/README.md.
const {deepSuite,buildNative,runNative} = require("./perft-tools.cjs");
const games = require("./perft/games.json");
const fixtures = buildNative();
const cases = [
  ...deepSuite.map(c => ({...c,fen:fixtures[c.id],label:`Standard ${c.id+1}`})),
  ...games.map(c => ({...c,label:`Game ${c.game} ply ${c.ply}`}))
];
const programs = [undefined,...process.argv.slice(2)];
const times = programs.map(() => cases.map(() => []));
const median = values => values.sort((a,b) => a-b)[Math.floor(values.length/2)];
for (let round=0; round<65; round++) {
  for (let j=0; j<programs.length; j++) {
    const index = (round+j)%programs.length;
    const pass = runNative(cases,[],programs[index]);
    if (round >= 2) pass.forEach((ms,i) => times[index][i].push(ms));
  }
}

let wins = 0;
const columns = ["Position","blood-chess",...programs.slice(1)];
if (programs.length > 1) columns.push("Lead");
console.log("Millions of leaves/s, median of 63 passes");
console.log(columns.join("\t"));
cases.forEach((c,i) => {
  const rates = times.map(rows => c.nodes/median(rows[i])/1000);
  const fields = [c.label,...rates.map(x => x.toFixed(2))];
  if (rates.length > 1) {
    const ratio = rates[0]/Math.max(...rates.slice(1));
    if (ratio > 1) wins++;
    fields.push(((ratio-1)*100).toFixed(2)+"%");
  }
  console.log(fields.join("\t"));
});
if (programs.length > 1) console.log(`blood-chess led all opponents on ${wins}/${cases.length} positions`);
