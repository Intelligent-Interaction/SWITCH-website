import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(path.join(root, p), 'utf8');
const html = read('site/index.html').replace('/* SITE_CSS */', read('site/site.css')).replace('/* SITE_JS */', read('site/site.js'));
const worker = `const PAGE = ${JSON.stringify(html)};\n${read('worker/index.js')}`;
writeFileSync(path.join(root, 'dist/server/index.js'), worker);
