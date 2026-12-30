// Build a double-clickable desktop edition. File URLs can't fetch GLBs, so ship
// them in classic script chunks and resolve their blob URLs only when requested.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const out = 'build/Wildfront',
  data = out + '/data';
fs.mkdirSync(data, { recursive: true });
const scripts = [];
const packs = {};
const mimes = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  json: 'application/json',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
};
let batch = '',
  id = 0;
function flush() {
  if (!batch) return;
  const name = 'data/textures-' + id++ + '.js';
  fs.writeFileSync(out + '/' + name, batch);
  scripts.push(name);
  batch = '';
}
for (const name of fs.readdirSync('public/assets', { recursive: true })) {
  const file = 'public/assets/' + name;
  if (!fs.statSync(file).isFile()) continue;
  const url = '/assets/' + name.replaceAll('\\', '/');
  const ext = name.split('.').pop();
  if (url.startsWith('/assets/fonts/') || url.endsWith('/front.webp')) {
    fs.mkdirSync(path.dirname(out + url), { recursive: true });
    fs.copyFileSync(file, out + url);
    if (ext !== 'webp' || url.endsWith('/front.webp')) continue;
  }
  const script =
    'packAsset(' +
    JSON.stringify(url) +
    ',"' +
    (mimes[ext] || 'application/octet-stream') +
    '","' +
    fs.readFileSync(file).toString('base64') +
    '");\n';
  if (ext === 'glb' || ext === 'hdr') {
    const part = 'data/model-' + id++ + '.js';
    fs.writeFileSync(out + '/' + part, script);
    packs[url] = part;
  } else {
    batch += script;
    if (batch.length > 3e6) flush();
  }
}
flush();
fs.writeFileSync(
  data + '/reader.js',
  `
const urls=new Map(),pending=new Map(),packs=${JSON.stringify(packs)};
function packAsset(path,type,encoded){
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 urls.set(path,URL.createObjectURL(new Blob([bytes],{type})));
}
function packedURL(url){
 return urls.get(url.split('?')[0])??url;
}
async function readPack(url){
 const key=url.split('?')[0];
 if(!urls.has(key)&&packs[key]){
   if(!pending.has(key))pending.set(key,new Promise((resolve,reject)=>{
     const script=document.createElement('script');
     script.src=packs[key];script.onload=()=>{script.remove();resolve()};script.onerror=reject;
     document.head.append(script);
   }));
   await pending.get(key);
 }
 return packedURL(url);
}
`,
);
await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2022',
  outfile: data + '/game.js',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.css': 'empty' },
  plugins: [
    {
      name: 'portable-assets',
      setup(api) {
        api.onLoad({ filter: /[/\\]src[/\\].*\.tsx?$/ }, ({ path: file }) => {
          let contents = fs.readFileSync(file, 'utf8');
          if (file.endsWith('realAssets.ts'))
            contents = contents.replace(/\.loadAsync\((.*)\);/g, '.loadAsync(await readPack($1));');
          if (file.endsWith('audio.ts') || file.endsWith('assetManifest.ts'))
            contents = 'const fetch=(url,options)=>window.fetch(packedURL(url),options);\n' + contents;
          if (file.endsWith('main.tsx'))
            contents =
              "import {DefaultLoadingManager} from 'three'; DefaultLoadingManager.setURLModifier(packedURL);\n" +
              contents;
          if (file.endsWith('visualRegistry.ts'))
            contents = contents.replace(/'\/assets\/aistudio\/[^']+'/g, 'packedURL($&)');
          if (file.endsWith('TitleEmblem.tsx'))
            contents = contents.replace(/`\/assets\/maps\/[^`]+`/g, 'packedURL($&)');
          return { contents, loader: file.endsWith('.tsx') ? 'tsx' : 'ts' };
        });
      },
    },
  ],
});
const css = fs
  .readdirSync('dist/assets')
  .filter((s) => s.endsWith('.css'))
  .map((s) => fs.readFileSync('dist/assets/' + s, 'utf8'))
  .join('\n');
const relative = css.replaceAll('/assets/', './assets/');
fs.writeFileSync(out + '/game.css', relative);
fs.writeFileSync(
  out + '/Play.html',
  `<!doctype html>
<html lang="en" class="dark"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vanguard Zero · Wildfront</title>
<link rel="stylesheet" href="game.css">
</head><body class="antialiased overflow-hidden" data-state="title">
<div id="root"></div>
${['data/reader.js', ...scripts, 'data/game.js'].map((file) => '<script defer src="' + file + '"></script>').join('\n')}
</body></html>`,
);

const guide = fs.readFileSync('README.md', 'utf8').split('## Build from source')[0];
fs.writeFileSync(out + '/Readme.txt', guide.replaceAll('**', '').replace(/^#+ /gm, ''));
