import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');const m=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));assert.equal(typeof m.default?.fetch,'function');
const page=await m.default.fetch(new Request('http://local/'),{},{});assert.equal(page.status,200);const html=await page.text();assert(html.includes('poster-layout'));assert(html.includes('scan-selected-sector'));assert(html.includes('hasAvailability'));assert(html.includes('Giao Đà Nẵng'));console.log('Standalone artifact: valid ESM, HTML, industry scanning and delivery availability and Signature poster included');
