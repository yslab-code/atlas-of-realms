import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve('dist');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ogg': 'audio/ogg' };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root + sep)) throw Error();
    const bytes = await readFile(path);
    const mime = types[extname(path)] || 'application/octet-stream';
    const isText = mime.startsWith('text/') || mime === 'application/javascript' || mime === 'application/json' || mime === 'image/svg+xml';
    res.writeHead(200, { 'Content-Type': isText ? mime + '; charset=utf-8' : mime, 'Cache-Control': 'no-cache' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => console.log('本机预览 http://127.0.0.1:' + server.address().port));
