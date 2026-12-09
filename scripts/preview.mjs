import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const page=readFileSync(new URL('../site/index.html',import.meta.url),'utf8').replace('/* SITE_CSS */',readFileSync(new URL('../site/site.css',import.meta.url),'utf8')).replace('/* SITE_JS */',readFileSync(new URL('../site/site.js',import.meta.url),'utf8'));
createServer((req,res)=>{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(page)}else{res.writeHead(404);res.end('Not found')}}).listen(4173,'127.0.0.1',()=>console.log('Local URL: http://127.0.0.1:4173'));
