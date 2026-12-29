const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const BB = '41.1500,47.1400,41.2250,47.2050';
const QUERY = `[out:json][timeout:180];(way[highway](${BB});way[building](${BB});relation[building](${BB});` +
  ['amenity','shop','tourism','leisure','historic','office'].map(k => `nwr[name][${k}](${BB});`).join('') + ');out geom;';
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const CACHE = path.join(__dirname, 'osm-cache.json');
let loading = null;

async function download() {
  for (const url of MIRRORS) {
    try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: QUERY }),
        headers: { 'User-Agent': 'ShekiSim/1.0' }, signal: AbortSignal.timeout(200000) });
      if (!r.ok) throw new Error(r.status);
      const text = await r.text(), json = JSON.parse(text);
      if (json.remark || !json.elements.length) throw new Error(json.remark || 'bos cavab');
      fs.writeFileSync(CACHE, text);
      return text;
    } catch (e) { console.log(url, e.message); }
  }
  throw new Error('Overpass cavab vermir');
}
const getMap = () => fs.existsSync(CACHE) ? Promise.resolve(fs.readFileSync(CACHE))
  : (loading ||= download().finally(() => loading = null));

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    if (url === '/map') {
      const data = await getMap();
      res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(data);
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  } catch (e) { res.writeHead(502); res.end(e.message); }
});

const wss = new WebSocketServer({ server, maxPayload: 2048 });
let nextId = 1;
const send = (from, msg) => wss.clients.forEach(c => {
  if (c !== from && c.room === from.room && c.readyState === 1) c.send(JSON.stringify(msg));
});
wss.on('connection', (ws, req) => {
  ws.id = nextId++;
  ws.room = new URL(req.url, 'http://x').searchParams.get('room') || 'sheki';
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m && (m.t === 's' || m.t === 'chat')) { m.id = ws.id; send(ws, m); }
  });
  ws.on('error', () => {});
  ws.on('close', () => send(ws, { t: 'leave', id: ws.id }));
});
server.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
