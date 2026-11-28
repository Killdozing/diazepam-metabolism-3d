import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path, encoding = 'utf8') => readFile(new URL(path, root), encoding);
const assets = {
  SERIF: '@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2',
  ITALIC: '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
  SANS: '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
};
let css = await read('src/atlas.css');
for (const [name, font] of Object.entries(assets)) {
  css = css.replace(
    '{{' + name + '}}',
    'data:font/woff2;base64,' + (await read('node_modules/' + font, 'base64'))
  );
}
const packages = ['three', '@fontsource/instrument-serif', '@fontsource-variable/dm-sans'];
const licenses = await Promise.all(
  packages.map(async (name) => name + '\n' + (await read('node_modules/' + name + '/LICENSE')))
);
const script = async (path) => (await read(path)).replace(/<\/script/gi, '<\\/script');
const parts = {
  CSS: css,
  DATA: (await read('src/pharmacology.json')).trim().replace(/</g, '\\u003c'),
  THREE: await script('node_modules/three/build/three.min.js'),
  GRAPH: await script('src/graph.js'),
  APP: await script('src/app.js'),
  LICENSES: licenses.join('\n\n').replace(/</g, '&lt;'),
};
const html = (await read('src/page.html')).replace(/\{\{([A-Z]+)\}\}/g, (_, name) => {
  if (!(name in parts)) throw new Error('Unknown template slot ' + name);
  return parts[name];
});
if (process.argv.includes('--check')) {
  if ((await read('index.html')) !== html)
    throw new Error('Rebuild index.html with npm run build.');
} else {
  await writeFile(new URL('index.html', root), html);
}
