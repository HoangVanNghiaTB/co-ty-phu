// Máy chủ khi đưa lên mạng: phát trang game đã đóng gói trong dist và giữ các phòng chơi.
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { attachRooms } from './rooms.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const root = fileURLToPath(new URL('../dist/', import.meta.url));

// đọc sẵn mọi tệp vào bộ nhớ: nhanh, và không đường dẫn lạ nào ra được ngoài dist
const files = new Map();
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name), type = TYPES[extname(path)] ?? 'application/octet-stream';
  const body = readFileSync(path);
  files.set(`/${relative(root, path).split(sep).join('/')}`, { type, body, zipped: /text|svg/.test(type) ? gzipSync(body) : null });
}

const server = createServer((request, response) => {
  const [pathname] = request.url.split('?');
  const file = files.get(pathname === '/' ? '/index.html' : pathname);
  if (!file) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return response.end('Không có trang này'); }
  const zip = file.zipped && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
  response.writeHead(200, {
    'Content-Type': file.type,
    // tên tệp trong assets đổi theo nội dung nên được lưu lâu dài
    'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    Vary: 'Accept-Encoding',
    ...(zip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  response.end(request.method === 'HEAD' ? undefined : zip ? file.zipped : file.body);
});
attachRooms(server, { alone: true });
const port = process.env.PORT || 10000;
server.listen(port, '0.0.0.0', () => console.log(`Cờ Tỷ Phú đang chạy ở cổng ${port}`));
