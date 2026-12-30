// A tiny static server for the demo and the browser tests. No dependencies.
//
//   node scripts/serve.mjs            # http://127.0.0.1:4390/demo/
//   PORT=5000 node scripts/serve.mjs
//
// Besides the repository's files it serves generated test images:
// /img/<name>.svg?w=<width>&h=<height>&delay=<ms>. Paths that do not exist
// get a 404, which the tests use for the error state.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 4390;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function testImage(name, params) {
  const w = Number(params.get('w')) || 1200;
  const h = Number(params.get('h')) || Math.round((w * 2) / 3);
  const hue = [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="hsl(${hue} 60% 45%)"/><text x="50%" y="50%" fill="#fff" font-family="sans-serif" font-size="${Math.round(h / 8)}" text-anchor="middle" dominant-baseline="middle">${name} ${w}</text></svg>`;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const delay = Number(url.searchParams.get('delay'));
  if (delay) await sleep(Math.min(delay, 10_000));

  const generated = url.pathname.match(/^\/img\/([\w-]+)\.svg$/);
  if (generated) {
    res.writeHead(200, { 'content-type': types['.svg'], 'cache-control': 'no-store' });
    res.end(testImage(generated[1], url.searchParams));
    return;
  }

  let path = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!path.startsWith(root) || path.split(sep).includes('node_modules')) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Serving ${root} at http://127.0.0.1:${port}/demo/`));
