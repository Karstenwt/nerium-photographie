import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';
import { extractGalleries, readEmbeddedGallery, readVisibleMedia, scrollGallery } from './extract_gallery.mjs';
import { validateResults } from './import-gallery.mjs';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), 'extract_gallery.mjs');
const galleries = [{ name: 'galerie-test', url: 'https://example.test/gallery' }];
const complete = { compId: 'comp-test', totalItemsCount: 2, initialItems: [{ mediaUrl: 'one.jpg' }, { mediaUrl: 'two.png' }] };

async function fixture(t, data = complete, frames = []) {
  const folder = await mkdtemp(join(tmpdir(), 'nerium-extract-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const state = { closed: false, launched: 0, scrolls: 0, reads: 0 };
  const page = {
    goto: async () => ({ ok: () => true, status: () => 200 }),
    waitForSelector: async () => {},
    setViewport: async () => {},
    evaluate: async fn => {
      if (fn.name === 'readEmbeddedGallery') return data;
      if (fn.name === 'scrollGallery') { state.scrolls++; return; }
      if (fn.name === 'readVisibleMedia') return frames[state.reads++] ?? [];
      throw new Error('Unknown callback');
    },
  };
  const browser = { newPage: async () => page, close: async () => { state.closed = true; } };
  return { folder, state, page, browser, options: { galleries, outputPath: join(folder, 'results.json'), launch: async () => { state.launched++; return browser; }, wait: async () => {}, log: () => {} } };
}

test('complete initial data produces a manifest accepted by the importer', async t => {
  const f = await fixture(t);
  const result = await extractGalleries(f.options);
  assert.deepEqual(result['galerie-test'].mediaUrls, ['one.jpg', 'two.png']);
  assert.equal(validateResults(result).length, 2);
  assert.equal(f.state.closed, true);
  assert.equal(f.state.scrolls, 0);
  assert.deepEqual(JSON.parse(await readFile(f.options.outputPath, 'utf8')), result);
  assert.deepEqual(await readdir(f.folder), ['results.json']);
});

test('collects lazy-loaded media without duplicate IDs and preserves discovery order', async t => {
  const f = await fixture(t, { ...complete, initialItems: [{ mediaUrl: 'one.jpg' }] }, [['one.jpg', 'two.png']]);
  const result = await extractGalleries(f.options);
  assert.deepEqual(result['galerie-test'].mediaUrls, ['one.jpg', 'two.png']);
  assert.equal(f.state.scrolls, 1);
  assert.equal(f.state.closed, true);
});

test('incomplete extraction is bounded, closes the browser and creates no manifest', async t => {
  const f = await fixture(t, { ...complete, initialItems: [{ mediaUrl: 'one.jpg' }] });
  await assert.rejects(extractGalleries(f.options), /incomplète/);
  assert.equal(f.state.scrolls, 5);
  assert.equal(f.state.closed, true);
  assert.deepEqual(await readdir(f.folder), []);
});

test('total scroll limit still applies when each scroll finds a new photo', async t => {
  const f = await fixture(t, { ...complete, totalItemsCount: 10, initialItems: [] }, [['one.jpg'], ['two.png'], ['three.jpg']]);
  await assert.rejects(extractGalleries({ ...f.options, maxScrolls: 3 }), /incomplète/);
  assert.equal(f.state.scrolls, 3);
  assert.equal(f.state.closed, true);
});

test('all galleries must succeed before publishing results', async t => {
  const f = await fixture(t);
  let count = 0;
  f.page.goto = async () => ({ ok: () => ++count === 1, status: () => 404 });
  await assert.rejects(extractGalleries({ ...f.options, galleries: [...galleries, { name: 'autre', url: 'https://example.test/other' }] }), /HTTP 404/);
  assert.deepEqual(await readdir(f.folder), []);
  assert.equal(f.state.closed, true);
});

test('HTTP, navigation, selector, page and data errors always close the browser', async t => {
  for (const mode of ['http', 'navigation', 'selector', 'newPage', 'data']) {
    await t.test(mode, async sub => {
      const f = await fixture(sub);
      if (mode === 'http') f.page.goto = async () => ({ ok: () => false, status: () => 503 });
      else if (mode === 'navigation') f.page.goto = async () => { throw new Error('Timeout'); };
      else if (mode === 'selector') f.page.waitForSelector = async () => { throw new Error('Missing Wix gallery'); };
      else if (mode === 'newPage') f.browser.newPage = async () => { throw new Error('Cannot create page'); };
      else f.page.evaluate = async () => { throw new Error('Malformed gallery'); };
      await assert.rejects(extractGalleries(f.options));
      assert.equal(f.state.closed, true);
      assert.deepEqual(await readdir(f.folder), []);
    });
  }
});

test('existing output is preserved and rejected before starting the browser', async t => {
  const f = await fixture(t);
  await writeFile(f.options.outputPath, 'previous complete list');
  await assert.rejects(extractGalleries(f.options), /existe déjà/);
  assert.equal(f.state.launched, 0);
  assert.equal(await readFile(f.options.outputPath, 'utf8'), 'previous complete list');
});

test('a missing output directory is rejected before starting the browser', async t => {
  const f = await fixture(t);
  await assert.rejects(extractGalleries({ ...f.options, outputPath: join(f.folder, 'missing', 'result.json') }), error => error.code === 'ENOENT');
  assert.equal(f.state.launched, 0);
});

test('a browser shutdown error prevents publication of a success result', async t => {
  const f = await fixture(t);
  f.browser.close = async () => { throw new Error('Cannot close browser'); };
  await assert.rejects(extractGalleries(f.options), /Cannot close browser/);
  assert.deepEqual(await readdir(f.folder), []);
});

test('a racing output is not replaced and temporary files are cleaned', async t => {
  const f = await fixture(t);
  f.browser.close = async () => { f.state.closed = true; await writeFile(f.options.outputPath, 'another extraction'); };
  await assert.rejects(extractGalleries(f.options), error => error.code === 'EEXIST');
  assert.equal(await readFile(f.options.outputPath, 'utf8'), 'another extraction');
  assert.deepEqual(await readdir(f.folder), ['results.json']);
});

test('invalid names, URLs and duplicate galleries are rejected without launching', async t => {
  const f = await fixture(t);
  for (const value of [[], null, [galleries[0], galleries[0]], [{ name: '../outside', url: galleries[0].url }], [{ name: 'test', url: 'file:///private/file' }]]) {
    await assert.rejects(extractGalleries({ ...f.options, galleries: value }));
  }
  assert.equal(f.state.launched, 0);
});

test('DOM callbacks parse Wix metadata, scope media to the right gallery and reject ambiguity', () => {
  const key = '14271d6f-ba62-d045-549b-ab972ae1f70e';
  const metadata = { appsWarmupData: { [key]: { 'comp-test_galleryData': { totalItemsCount: 1, items: [{ mediaUrl: 'one.jpg', metaData: { title: 'Photo' } }] } } } };
  const scripts = [{ textContent: 'invalid json' }, { textContent: JSON.stringify(metadata) }];
  const context = { document: { querySelectorAll: () => scripts } };
  const data = runInNewContext(`(${readEmbeddedGallery.toString()})()`, context);
  assert.equal(data.compId, 'comp-test');
  assert.equal(data.initialItems[0].title, 'Photo');
  metadata.appsWarmupData[key]['comp-other_galleryData'] = { items: [], totalItemsCount: 0 };
  scripts[1].textContent = JSON.stringify(metadata);
  assert.throws(() => runInNewContext(`(${readEmbeddedGallery.toString()})()`, context), /Une seule galerie/);
  const img = value => ({ currentSrc: '', getAttribute: attribute => attribute === 'data-src' ? value : null });
  const target = { id: 'pro-gallery-container-comp-test', scrollTop: 0, querySelectorAll: () => [img('https://static.wixstatic.com/media/account~mv2.jpg/v1/fit/w_2400/ignored.jpg'), img('https://elsewhere.test/media/other.jpg')] };
  const other = { id: 'pro-gallery-container-other', querySelectorAll: () => [img('https://static.wixstatic.com/media/wrong.jpg')] };
  const dom = { document: { querySelectorAll: () => [other, target] }, URL, window: { scrollBy: () => {} } };
  const media = runInNewContext(`(${readVisibleMedia.toString()})('comp-test')`, dom);
  assert.deepEqual(Array.from(media), ['account~mv2.jpg']);
  runInNewContext(`(${scrollGallery.toString()})('comp-test')`, dom);
  assert.equal(target.scrollTop, 2000);
});

test('CLI help works without Puppeteer and invalid configuration returns an error code', async t => {
  const f = await fixture(t);
  const help = await run(process.execPath, [script, '--help'], { cwd: f.folder });
  assert.match(help.stdout, /Outil historique Wix/);
  const config = join(f.folder, 'config.json');
  await writeFile(config, '[]');
  await assert.rejects(run(process.execPath, [script, '--config', config, '--output', f.options.outputPath]), error => error.code === 1);
  await assert.rejects(run(process.execPath, [script, '--unknown']), error => error.code === 1);
});
