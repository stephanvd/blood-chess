const {chromium} = require("playwright-core");
const test = require("node:test");
const assert = require("node:assert/strict");
const {standard,buildWasm} = require("./perft-tools.cjs");

test("browser perft matches chess.js and the 218-move stress position",async t => {
  const data = buildWasm().toString("base64");
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium"});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const cases = [
    {id:0,depth:0,nodes:1},{id:0,depth:1,nodes:20},{id:0,depth:2,nodes:400},
    {id:0,depth:3,nodes:8902},{id:1,depth:1,nodes:48},{id:1,depth:2,nodes:2039},
    {id:2,depth:3,nodes:2812},...standard,{id:7,depth:1,nodes:218},{id:7,depth:3,nodes:19073}
  ];
  const counts = await page.evaluate(async ({data,cases}) => {
    const bytes = Uint8Array.from(atob(data),c => c.charCodeAt(0));
    const {instance} = await WebAssembly.instantiate(bytes);
    return cases.map(({id,depth}) => Number(instance.exports.count(id,depth)));
  },{data,cases});
  assert.deepEqual(counts,cases.map(c => c.nodes));
});
