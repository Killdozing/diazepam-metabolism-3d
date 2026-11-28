const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (...segments) => fs.readFileSync(path.join(__dirname, '..', ...segments), 'utf8');
const html = read('index.html');
const data = JSON.parse(read('src', 'pharmacology.json'));
const { compounds, pathways, sources } = data;
const products = (name) =>
  pathways
    .filter((p) => p.from === name)
    .map((p) => p.to)
    .sort();
const pathTo = (from, to) => pathways.find((p) => p.from === from && p.to === to);

test('the two initial reactions and both downstream oxazepam precursors are distinct', () => {
  assert.deepEqual(products('Diazepam'), ['Nordiazepam', 'Temazepam']);
  assert.deepEqual(
    pathways
      .filter((p) => p.to === 'Oxazepam')
      .map((p) => p.from)
      .sort(),
    ['Nordiazepam', 'Temazepam']
  );
  const nord = pathTo('Diazepam', 'Nordiazepam'),
    tem = pathTo('Diazepam', 'Temazepam');
  assert.equal(nord.enzyme, 'CYP2C19 + CYP3A4');
  assert.equal(nord.reaction, 'N-demethylation');
  assert.equal(tem.enzyme, 'CYP3A4');
  assert.equal(tem.reaction, '3-hydroxylation');
  for (const name of ['Nordiazepam', 'Temazepam']) {
    const step = pathTo(name, 'Oxazepam');
    assert.equal(step.enzyme, 'CYP3A4*');
    assert.ok(step.sources.includes('cyp'));
  }
  assert.equal(pathTo('Nordiazepam', 'Oxazepam').reaction, '3-hydroxylation');
  assert.match(pathTo('Temazepam', 'Oxazepam').reaction, /N-demethylation/);
  assert.equal(pathTo('Temazepam', 'Oxazepam').minor, true);
});

test('UGTs form inactive conjugates of both hydroxy metabolites for urinary excretion', () => {
  for (const name of ['Temazepam', 'Oxazepam']) {
    const step = pathTo(name, name + ' glucuronide');
    assert.equal(step.phase, 'II');
    assert.equal(step.enzyme, 'UGTs');
    assert.equal(compounds[step.to].active, false);
    assert.equal(compounds[step.to].halfLife, null);
    assert.match(compounds[step.to].excretion, /urinary excretion/i);
  }
  assert.match(compounds.Temazepam.note, /Direct glucuronidation predominates/);
  assert.deepEqual(
    Object.keys(compounds).filter((name) => compounds[name].active),
    ['Diazepam', 'Nordiazepam', 'Temazepam', 'Oxazepam']
  );
});

test('every pathway leads downstream and temazepam can be conjugated directly', () => {
  assert.equal(pathways.length, 6);
  for (const p of pathways) {
    assert.ok(compounds[p.from].stage < compounds[p.to].stage);
    if (p.phase === 'I') assert.doesNotMatch(p.enzyme, /UGT/);
  }
  assert.equal(compounds['Temazepam glucuronide'].stage, compounds.Oxazepam.stage);
});

test('terminal label values and direct-dose study ranges keep their context and provenance', () => {
  const d = compounds.Diazepam.halfLife,
    n = compounds.Nordiazepam.halfLife;
  assert.equal(d.upper, 48);
  assert.equal(n.upper, 100);
  assert.equal(d.source, 'valium');
  assert.equal(n.source, 'valium');
  assert.match(d.context, /hepatic impairment/);
  const t = compounds.Temazepam.halfLife,
    o = compounds.Oxazepam.halfLife;
  assert.deepEqual(t.range, [3.5, 18.4]);
  assert.equal(t.mean, 8.8);
  assert.match(t.context, /after temazepam administration/i);
  assert.deepEqual(o.range, [5.7, 10.9]);
  assert.equal(o.mean, 8.2);
  assert.equal(o.approximateMean, true);
  assert.match(o.context, /single dose.*12 volunteers/);
  assert.equal(t.source, 'temazepam');
  assert.equal(o.source, 'oxazepam');
});

test('the published page uses the reviewed, fully referenced clinical dataset', () => {
  const embedded = html.match(
    /<script id="pharmacologyData" type="application\/json">([\s\S]*?)<\/script>/
  );
  assert.deepEqual(JSON.parse(embedded[1]), data);
  for (const item of [...Object.values(compounds), ...pathways]) {
    assert.ok(item.sources.length);
    for (const id of item.sources) assert.match(sources[id].url, /^https:\/\//);
  }
  assert.ok(sources.fda2023.url.endsWith('013263Orig1s100lbl.pdf'));
});

test('the single-file distribution embeds scripts, fonts and third-party notices', () => {
  assert.doesNotMatch(html, /<script\s+src=|<link[^>]+rel="stylesheet"/i);
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const assets = [...css.matchAll(/url\(["']?([^)"']+)/g)].map((m) => m[1]);
  assert.equal(assets.length, 3);
  assert.ok(assets.every((url) => url.startsWith('data:font/woff2;base64,')));
  assert.match(html, /id="third-party-notices"/);
  assert.match(html, /SIL OPEN FONT LICENSE/i);
  assert.match(html, /Copyright .*Three\.js Authors/i);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 3);
  for (const [, script] of scripts) assert.doesNotThrow(() => new vm.Script(script));
});
