const fs = require('fs'), path = require('path');
const SSNet = require(path.join(__dirname, '..', 'app', 'ai-net.js'));
const mdir = process.argv[2], D = process.env.SS_DATA || path.join(__dirname, 'data');
const spec = JSON.parse(fs.readFileSync(path.join(mdir, 'model.json')));
const b = fs.readFileSync(path.join(mdir, 'model.bin')); const net = SSNet.load(spec, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const xb = fs.readFileSync(D + '/hand_x.bin'), X = new Float32Array(xb.buffer.slice(xb.byteOffset, xb.byteOffset + xb.length));
const Y = JSON.parse(fs.readFileSync(D + '/hand_y.json'));
const CAT = {tshirt:'tees',polo:'tees',longsleeve:'tees',top:'tees',hoodie:'knit',shirt:'shirts',sweater:'knit',cardigan:'knit',jacket:'outer',blazer:'outer',coat:'outer',jeans:'jeans',trousers:'jeans',shorts:'jeans',skirt:'dresses',dress:'dresses',jumpsuit:'dresses',shoes:'shoes',bag:'bags',backpack:'bags',hat:'hat',underwear:'underwear',other:'other'};
const n = 224 * 224 * 3; let t = 0, c = 0, ms = 0;
for (let i = 0; i < Y.length; i++) {
  const s = Date.now(); const p = SSNet.softmax(net.run(X.subarray(i * n, (i + 1) * n))); ms += Date.now() - s;
  let am = 0; const agg = {};
  for (let k = 0; k < p.length; k++) { if (p[k] > p[am]) am = k; const cc = CAT[spec.classes[k]]; agg[cc] = (agg[cc] || 0) + p[k]; }
  const pc = Object.keys(agg).reduce((a, b) => agg[a] >= agg[b] ? a : b);
  t += Y[i].includes(spec.classes[am]); c += Y[i].map(o => CAT[o]).includes(pc);
}
console.log(path.basename(mdir), 'hand test: type acc', (t / Y.length).toFixed(3), 'category acc', (c / Y.length).toFixed(3), 'avg ms', Math.round(ms / Y.length));
