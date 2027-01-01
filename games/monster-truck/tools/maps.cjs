// Lê web/maps/<id>.js e os PNG de altura sem navegador, para os testes
const fs = require('fs'), path = require('path'), zlib = require('zlib'), dir = path.join(__dirname, '../web/maps');
function png(file) { // só o que o build_tracks.py grava: 8 bits por canal, rgb
  const b = fs.readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = []; for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8); if (t === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n)); p += n + 12; }
  const d = zlib.inflateSync(Buffer.concat(parts)), L = w * 3, o = new Uint8Array(L * h);
  for (let y = 0; y < h; y++) { const f = d[y * (L + 1)]; for (let x = 0; x < L; x++) { const i = y * L + x, a = x > 2 ? o[i - 3] : 0, u = y ? o[i - L] : 0, c = y && x > 2 ? o[i - L - 3] : 0; let v = d[y * (L + 1) + 1 + x]; if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } o[i] = v; } }
  return { w, h, o };
}
module.exports = id => { require(path.join(dir, id + '.js')); const T = globalThis.TrackData[id]; for (const [k, f] of [['near', 'h'], ['far', 'f']]) { const { w, h, o } = png(path.join(dir, `${id}-${f}.png`)), a = new Uint16Array(w * h); for (let i = 0; i < a.length; i++) a[i] = o[i * 3] * 256 + o[i * 3 + 1]; T[k].data = a; } return T; };
