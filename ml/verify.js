const fs = require('fs'), path = require('path');
const SSNet = require(path.join(__dirname, '..', 'app', 'ai-net.js'));
const dir = process.argv[2], mdir = process.argv[3];
const spec = JSON.parse(fs.readFileSync(path.join(mdir, 'model.json')));
const b = fs.readFileSync(path.join(mdir, 'model.bin')); const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const net = SSNet.load(spec, buf);
const xb = fs.readFileSync(path.join(dir, 'x.bin')), X = new Float32Array(xb.buffer.slice(xb.byteOffset, xb.byteOffset + xb.length));
const lb = fs.readFileSync(path.join(dir, 'logits.bin')), L = new Float32Array(lb.buffer.slice(lb.byteOffset, lb.byteOffset + lb.length));
const n = 224 * 224 * 3, K = spec.classes.length, N = X.length / n;
let maxd = 0, agree = 0;
for (let i = 0; i < N; i++) {
  const t = Date.now(); const z = net.run(X.subarray(i * n, (i + 1) * n)); const ms = Date.now() - t;
  let am = 0, bm = 0;
  for (let k = 0; k < K; k++) { maxd = Math.max(maxd, Math.abs(z[k] - L[i * K + k])); if (z[k] > z[am]) am = k; if (L[i * K + k] > L[i * K + bm]) bm = k; }
  agree += am === bm; console.log('img', i, 'js', am, 'keras', bm, ms + 'ms');
}
console.log('max |diff| logits', maxd.toFixed(5), 'argmax agree', agree + '/' + N);
