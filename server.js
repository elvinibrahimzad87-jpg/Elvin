const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 10000;
const BB = '41.1500,47.1400,41.2250,47.2050';
const Q = `[out:json][timeout:180];(way[highway](${BB});way[building](${BB});relation[building](${BB});` + ['amenity','shop','tourism','leisure','historic','office'].map(k => `nwr[name][${k}](${BB});`).join('') + ');out geom;';
const M = ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
const CACHE = path.join(__dirname, 'osm_shaki.json');
let loading = null;
const send = (r, c, t, m = 'text/plain; charset=utf-8') => { if (!r.headersSent && !r.writableEnded) { r.writeHead(c, { 'Content-Type': m }); r.end(t); } };
function html(r) {
  const f = ['index.html', 'index (1).html'].map(n => path.join(__dirname, n)).find(p => fs.existsSync(p));
  if (!f) return send(r, 404, 'index.html tapilmadi');
  fs.readFile(f, (e, d) => e ? send(r, 500, 'HTML xeta') : send(r, 200, d, 'text/html; charset=utf-8'));
}
async function osm() {
  if (fs.existsSync(CACHE)) return fs.readFileSync(CACHE, 'utf8');
  if (loading) return loading;
  loading = (async () => {
    for (const u of M) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'User-Agent': 'ShekiSim/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(Q) });
        if (!r.ok) throw 0;
        const t = await r.text(); fs.writeFileSync(CACHE, t); return t;
      } catch (_) {}
    }
    return '{"elements":[]}';
  })();
  try { return await loading; } finally { loading = null; }
}
const srv = http.createServer(async (req, res) => {
  const u = (req.url || '/').split('?')[0];
  if (u === '/' || u === '/index.html') return html(res);
  if (u === '/osm') { try { return send(res, 200, await osm(), 'application/json; charset=utf-8'); } catch (_) { return send(res, 500, 'OSM xeta'); } }
  send(res, 404, 'Not found');
});
const wss = new WebSocketServer({ server: srv }), clients = new Map();
wss.on('connection', ws => {
  const id = Math.random().toString(36).slice(2, 9);
  clients.set(ws, { id }); ws.send(JSON.stringify({ type: 'init', id }));
  ws.on('message', raw => { for (const [p] of clients) if (p !== ws && p.readyState === 1) p.send(raw.toString()); });
  ws.on('close', () => clients.delete(ws));
});
srv.listen(PORT, '0.0.0.0', () => console.log('Server running on', PORT));
