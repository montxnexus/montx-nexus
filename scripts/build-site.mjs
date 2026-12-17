import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'dist');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const entries = await readdir(root, { withFileTypes: true });
for (const entry of entries) {
  if (entry.isFile() && (/\.html$/i.test(entry.name) || ['_headers', 'manifest.webmanifest', 'sw.js'].includes(entry.name))) {
    await cp(path.join(root, entry.name), path.join(out, entry.name));
  }
}
await stat(path.join(root, 'assets'));
await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
await stat(path.join(out, 'index.html'));
await stat(path.join(out, 'assets', 'js'));
await stat(path.join(out, 'assets', 'css'));
console.log('Prepared static MontX V7.6 Cloudflare assets in dist/');
