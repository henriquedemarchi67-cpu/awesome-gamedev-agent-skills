// Calcula o que dá para ver de cada trecho de 100 m da estrada e grava web/visibility.js.
// Desenha a serra de verdade a partir de milhares de pontos onde a câmera pode estar; o que nunca aparece fica fora do desenho.
// Uso: node tools/build_visibility.cjs caminho/three.min.js [de até arquivo]   (precisa do Playwright; sem "de até" faz tudo em 4 processos)
const http = require('http'), fs = require('fs'), path = require('path'), { fork } = require('child_process'), root = path.join(__dirname, '../web'), [, , lib, from, to, out] = process.argv;
async function work(a, b) {
  const { chromium } = require('playwright'), type = { js: 'text/javascript', html: 'text/html', jpg: 'image/jpeg', webp: 'image/webp' };
  const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[f.split('.').pop()] }); r.end(fs.readFileSync(f)); }).listen(0);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await browser.newPage({ viewport: { width: 320, height: 200 } });
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; }); await p.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(lib), contentType: 'text/javascript' })); await p.route('**/fonts.g*/**', r => r.abort());
  await p.route('**/visibility.js', r => r.fulfill({ body: "const Visible = { strips: '', things: '', lands: '' };", contentType: 'text/javascript' })); // sem os dados velhos, o jogo mostra tudo
  await p.goto(`http://localhost:${srv.address().port}/#teste`); await p.waitForFunction('window.jogo', null, { timeout: 40000, polling: 200 });
  const res = await p.evaluate(([a, b]) => {
    const { M, LENGTH } = Road, R = jogo.renderer, gl = R.getContext(), N = World.far.length, CH = World.CH, scene = new THREE.Scene(), ghosts = new THREE.Scene(), box = World.tiles.length, SIZE = 512, rt = new THREE.WebGLRenderTarget(SIZE, SIZE), px = new Uint8Array(SIZE * SIZE * 4), cam = new THREE.PerspectiveCamera(90, 1, 1.5, 16000);
    R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = false; R.setClearColor(0, 1); scene.matrixWorldAutoUpdate = ghosts.matrixWorldAutoUpdate = false;
    const flat = (g, id) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector3((id & 255) / 255, (id >> 8) / 255, 0) } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }' })); return m; };
    const coarse = World.far.map((m, i) => { const o = flat(m.geometry, i + 1); scene.add(o); return o; }), fine = new Map(); World.tiles.forEach((m, i) => scene.add(flat(m.geometry, N + 1 + i)));
    // O que fica em cima da estrada (mata, placas, pórticos, pedras): cópias da faixa levantadas até a altura de uma árvore
    const see = new THREE.ShaderMaterial({ depthWrite: false, colorWrite: false, side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' });
    const ghost = World.far.map((m, i) => { const list = [1, 4, 8, 12].map(h => { const o = new THREE.Mesh(m.geometry, see); o.position.y = h * M; o.updateMatrixWorld(); o.frustumCulled = false; return o; }); const s = m.geometry.boundingSphere.clone(); s.radius += 13 * M; return { list, s }; }), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), rows = [], one = new THREE.Scene(); one.matrixWorldAutoUpdate = false;
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
    for (let c = a; c < Math.min(b, N); c++) {
      for (let n = Math.max(c - 3, 0); n <= Math.min(c + 3, N - 1); n++) if (!fine.has(n)) fine.set(n, World.ribbonOf(n)); for (const [n, g] of [...fine]) if (Math.abs(n - c) > 3) { g.dispose(); fine.delete(n); }
      coarse.forEach((o, n) => { o.geometry = fine.get(n) || World.far[n].geometry; });
      const land = new Set(), things = new Set();
      for (let k = 0; k < 8; k++) {
        const s = Math.min((c + (k + 0.5) / 8) * CH, LENGTH - 2);
        for (const [u, h] of [[-Road.left(s) + 3, 10], [-Road.left(s) + 3, 30], [Road.right(s) - 5, 17], [0, 60]]) {
          const q = Road.point(s, u); cam.position.set(q.x, Road.level(s) + h, q.z);
          for (const d of dirs) {
            cam.up.set(0, d[1] ? 0 : 1, d[1] ? 1 : 0); cam.lookAt(q.x + d[0], cam.position.y + d[1], q.z + d[2]); cam.updateMatrixWorld(); R.setRenderTarget(rt); R.autoClear = true; R.render(scene, cam); gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0, last = -1; i < px.length; i += 4) { const id = px[i] + px[i + 1] * 256; if (id !== last) { last = id; if (id) land.add(id); } }
            fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const ask = []; R.autoClear = false;
            ghost.forEach((o, n) => { if (things.has(n) || !fr.intersectsSphere(o.s)) return; const Q = gl.createQuery(); one.children = o.list; gl.beginQuery(gl.ANY_SAMPLES_PASSED, Q); R.render(one, cam); gl.endQuery(gl.ANY_SAMPLES_PASSED); ask.push([n, Q]); });
            gl.finish(); window.ask = (window.ask || []); for (const [n, Q] of ask) window.ask.push([things, n, Q]);
          }
        }
      }
      rows.push({ c, land, things });
    }
    return new Promise(done => { const wait = () => { window.ask = window.ask.filter(([set, n, Q]) => { if (!gl.getQueryParameter(Q, gl.QUERY_RESULT_AVAILABLE)) return true; if (gl.getQueryParameter(Q, gl.QUERY_RESULT)) set.add(n); gl.deleteQuery(Q); return false; }); if (window.ask.length) setTimeout(wait, 20); else done({ N, tiles: box, rows: rows.map(r => ({ c: r.c, land: [...r.land], things: [...r.things] })) }); }; setTimeout(wait, 20); });
  }, [a, b]);
  await browser.close(); srv.close(); return res;
}
(async () => {
  if (from) { fs.writeFileSync(out, JSON.stringify(await work(+from, +to))); return; }
  const os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vis-')), parts = 4, count = 200, size = Math.ceil(count / parts); // trechos de 100 m
  const files = await Promise.all(Array.from({ length: parts }, (_, i) => new Promise((ok, no) => { const f = path.join(dir, i + '.json'); fork(__filename, [lib, i * size, Math.min((i + 1) * size, count), f]).on('exit', c => c ? no(new Error('parte ' + i)) : ok(f)); })));
  const all = files.map(f => JSON.parse(fs.readFileSync(f))), { N, tiles } = all[0], rows = all.flatMap(a => a.rows).sort((a, b) => a.c - b.c), pack = (set, n) => { const a = Buffer.alloc(Math.ceil(n / 8)); for (const i of set) a[i >> 3] |= 1 << (i & 7); return a.toString('base64'); };
  // Folga: cada trecho também enxerga tudo o que os dois vizinhos enxergam
  const near = (c, f) => new Set(rows.filter(r => Math.abs(r.c - c) <= 1).flatMap(f)), strips = [], lands = [], things = [];
  for (const { c } of rows) { const s = near(c, r => r.land.filter(i => i <= N).map(i => i - 1)); for (let n = c - 2; n <= c + 2; n++) if (n >= 0 && n < N) s.add(n); const t = near(c, r => r.things); for (const n of s) t.add(n); strips.push(pack(s, N)); things.push(pack(t, N)); lands.push(pack(near(c, r => r.land.filter(i => i > N).map(i => i - N - 1)), tiles)); }
  fs.writeFileSync(path.join(root, 'visibility.js'), `// Gerado por tools/build_visibility.cjs: o que dá para ver de cada trecho de 100 m. Um bit por trecho da estrada ou quadro da serra.\nconst Visible = { strips: ${JSON.stringify(strips.join('|'))}, things: ${JSON.stringify(things.join('|'))}, lands: ${JSON.stringify(lands.join('|'))} };\n`);
  const avg = f => (rows.reduce((n, r) => n + f(r), 0) / rows.length).toFixed(1); console.log('trechos', rows.length, 'de', N, '| vistos por ponto: estrada', avg(r => r.land.filter(i => i <= N).length), 'serra', avg(r => r.land.filter(i => i > N).length), 'de', tiles, '| coisas', avg(r => r.things.length));
})().catch(e => { console.error(e); process.exit(1); });
