'use strict';
const fs = require('node:fs');
const path = require('node:path');
const harness = require('./harness');
const { UPGRADES, META, SHOP } = harness.loadGame(harness.buildSandbox());
const data = JSON.stringify({ UPGRADES, META, SHOP }).replace(/</g, '\\u003c');
const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
if (!process.argv[2] || path.extname(process.argv[2]) !== '.html') throw Error('需要指定 .html 输出文件');
const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><title>BACKSTAGE BLACKOUT · 强化图鉴</title>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><style>body{margin:0;background:#0d0c16}
${read('upgrades.css')}</style></head>
<body><main id="upgrades" aria-labelledby="guide-title"></main>
<script>window.G=${data};</script>
<script>${read('56-upgrades.js')}</script></body></html>`;
fs.writeFileSync(process.argv[2], html);
console.log(UPGRADES.length, META.length, SHOP.items.length, UPGRADES.reduce((obj, u) => {
  obj[u.rarity] = (obj[u.rarity] || 0) + 1; return obj;
}, {}));
