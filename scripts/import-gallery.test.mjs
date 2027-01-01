import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { importGalleries, validateResults } from './import-gallery.mjs';

const run = promisify(execFile);
const scriptDir = dirname(fileURLToPath(import.meta.url));
const gallery = { 'galerie-test': { mediaUrls: ['image~mv2.jpg'], totalItemsCount: 1 } };
const image = await sharp({ create: { width: 24, height: 16, channels: 3, background: '#c9a057' } }).png().toBuffer();

async function fixture(t, data = gallery) {
  const folder = await mkdtemp(join(tmpdir(), 'nerium-import-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const inputPath = join(folder, 'liste.json');
  const outputRoot = join(folder, 'photos');
  await writeFile(inputPath, JSON.stringify(data));
  return { folder, inputPath, outputRoot, log: () => {} };
}

const fakeImage = async () => new Response(image, { status: 200 });

test('dry run makes no request and creates no output directory', async t => {
  const options = await fixture(t);
  const report = await importGalleries({ ...options, fetchImpl: () => { throw new Error('No network expected'); } });
  assert.deepEqual(report, { planned: 1, imported: 0, skipped: 0, failed: 0, dryRun: true });
  assert.deepEqual(await readdir(options.folder), ['liste.json']);
});

test('imports a decodable AVIF and preserves it on repeated runs', async t => {
  const options = await fixture(t);
  let requests = 0;
  const report = await importGalleries({ ...options, apply: true, fetchImpl: async url => {
    requests++;
    assert.equal(new URL(url).hostname, 'static.wixstatic.com');
    return fakeImage();
  } });
  assert.equal(report.imported, 1);
  const folder = join(options.outputRoot, 'galerie-test');
  const target = join(folder, 'galerie-test-01.avif');
  const before = await readFile(target);
  const meta = await sharp(before).metadata();
  assert.equal(meta.width, 24);
  assert.equal(meta.height, 16);
  await sharp(before).raw().toBuffer();
  const second = await importGalleries({ ...options, apply: true, fetchImpl: () => { throw new Error('Must not download again'); } });
  assert.equal(second.skipped, 1);
  assert.equal(requests, 1);
  assert.deepEqual(await readFile(target), before);
  assert.deepEqual(await readdir(folder), ['galerie-test-01.avif']);
});

test('existing originals and unrelated AVIFs are never deleted or replaced', async t => {
  const options = await fixture(t);
  const folder = join(options.outputRoot, 'galerie-test');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'galerie-test-01.avif'), 'original à conserver');
  await writeFile(join(folder, 'ancienne-photo.avif'), 'autre original');
  const report = await importGalleries({ ...options, apply: true, fetchImpl: () => { throw new Error('No network expected'); } });
  assert.equal(report.skipped, 1);
  assert.equal(await readFile(join(folder, 'galerie-test-01.avif'), 'utf8'), 'original à conserver');
  assert.equal(await readFile(join(folder, 'ancienne-photo.avif'), 'utf8'), 'autre original');
});

test('validates the entire manifest before any directory or request', async t => {
  const options = await fixture(t, { ...gallery, incomplete: { mediaUrls: ['one.jpg'], totalItemsCount: 2 } });
  await assert.rejects(importGalleries({ ...options, apply: true, fetchImpl: () => { throw new Error('No network expected'); } }), /incomplète/);
  assert.deepEqual(await readdir(options.folder), ['liste.json']);
});

test('supports complete item lists returned by the historical extractor', () => {
  const plan = validateResults({ famille: { items: [{ mediaUrl: 'one.jpg' }, { mediaUrl: 'two.png' }], totalItemsCount: 2 } });
  assert.deepEqual(plan.map(p => p.file), ['famille-01.avif', 'famille-02.avif']);
});

test('rejects traversal, full URLs, malformed lists, duplicates and missing photos', () => {
  for (const value of [
    {}, [], null,
    { '../ailleurs': gallery['galerie-test'] },
    { test: { mediaUrls: ['../photo.jpg'] } },
    { test: { mediaUrls: ['https://example.com/photo.jpg'] } },
    { test: { mediaUrls: ['a.jpg', 'a.jpg'] } },
    { test: { mediaUrls: [null] } },
    { test: { mediaUrls: [] } },
    { test: { mediaUrls: ['a.jpg'], totalItemsCount: 2 } },
  ]) assert.throws(() => validateResults(value));
});

test('download and conversion failures leave no partial photo or temporary file', async t => {
  for (const [name, fetchImpl] of [
    ['http', async () => new Response('not found', { status: 404 })],
    ['corrupt', async () => new Response('not an image')],
    ['empty', async () => new Response(null)],
    ['oversized', async () => new Response('x', { headers: { 'content-length': '33554433' } })],
    ['oversized stream without length', async () => new Response(new Uint8Array(33554433))],
    ['timeout', async () => { throw new Error('Timeout'); }],
  ]) {
    await t.test(name, async sub => {
      const options = await fixture(sub);
      const report = await importGalleries({ ...options, apply: true, fetchImpl });
      assert.equal(report.failed, 1);
      assert.equal(report.imported, 0);
      assert.deepEqual(await readdir(join(options.outputRoot, 'galerie-test')), []);
    });
  }
});

test('refuses symbolic link destinations before writing or downloading', async t => {
  for (const destination of ['root', 'gallery', 'photo']) {
    await t.test(destination, async sub => {
      const options = await fixture(sub);
      const outside = join(options.folder, 'outside');
      await mkdir(outside);
      const folder = join(options.outputRoot, 'galerie-test');
      if (destination === 'root') await symlink(outside, options.outputRoot);
      else if (destination === 'gallery') {
        await mkdir(options.outputRoot);
        await symlink(outside, folder);
      } else {
        await mkdir(folder, { recursive: true });
        await writeFile(join(outside, 'original.avif'), 'original');
        await symlink(join(outside, 'original.avif'), join(folder, 'galerie-test-01.avif'));
      }
      await assert.rejects(importGalleries({ ...options, apply: true, fetchImpl: () => { throw new Error('No network expected'); } }), /refusée|ordinaire/);
      assert.deepEqual(await readdir(outside), destination === 'photo' ? ['original.avif'] : []);
    });
  }
});

test('simultaneous imports publish one complete file without replacing it', async t => {
  const options = await fixture(t);
  let requests = 0;
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  const fetchImpl = async () => {
    requests++;
    if (requests === 2) release();
    await ready;
    return fakeImage();
  };
  const reports = await Promise.all([
    importGalleries({ ...options, apply: true, fetchImpl }),
    importGalleries({ ...options, apply: true, fetchImpl }),
  ]);
  assert.equal(reports.reduce((sum, r) => sum + r.imported, 0), 1);
  assert.equal(reports.reduce((sum, r) => sum + r.skipped, 0), 1);
  const folder = join(options.outputRoot, 'galerie-test');
  assert.deepEqual(await readdir(folder), ['galerie-test-01.avif']);
  await sharp(join(folder, 'galerie-test-01.avif')).raw().toBuffer();
});

test('retry imports missing photos after a partial failure and preserves successes', async t => {
  const options = await fixture(t, { 'galerie-test': { mediaUrls: ['one.jpg', 'two.jpg'], totalItemsCount: 2 } });
  const report = await importGalleries({ ...options, apply: true, fetchImpl: async url => url.endsWith('two.jpg') ? new Response('failure', { status: 503 }) : fakeImage() });
  assert.equal(report.imported, 1);
  assert.equal(report.failed, 1);
  const first = join(options.outputRoot, 'galerie-test', 'galerie-test-01.avif');
  const before = await readFile(first);
  const retry = await importGalleries({ ...options, apply: true, fetchImpl: fakeImage });
  assert.equal(retry.imported, 1);
  assert.equal(retry.skipped, 1);
  assert.equal(retry.failed, 0);
  assert.deepEqual(await readFile(first), before);
});

test('respects orientation and the 2400 pixel limit without upscaling small images', async t => {
  const options = await fixture(t);
  const source = await sharp({ create: { width: 2600, height: 24, channels: 3, background: '#ffffff' } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const report = await importGalleries({ ...options, apply: true, fetchImpl: async () => new Response(source) });
  assert.equal(report.imported, 1);
  const result = await sharp(join(options.outputRoot, 'galerie-test', 'galerie-test-01.avif')).metadata();
  assert.equal(result.height, 2400);
  assert(result.width < result.height);
});

test('shell entry works from another directory and invalid input exits unsuccessfully', async t => {
  const options = await fixture(t);
  const shell = join(scriptDir, 'download_and_convert.sh');
  const result = await run('bash', [shell, '--input', options.inputPath, '--output', options.outputRoot], { cwd: options.folder });
  assert.match(result.stdout, /Simulation/);
  assert.deepEqual(await readdir(options.folder), ['liste.json']);
  await writeFile(options.inputPath, 'not json');
  await assert.rejects(run('bash', [shell, '--input', options.inputPath, '--output', options.outputRoot, '--apply'], { cwd: options.folder }), error => error.code === 1);
  const help = await run('bash', [shell, '--help'], { cwd: options.folder });
  assert.match(help.stdout, /--apply/);
  await assert.rejects(run('bash', [shell, '--unknown'], { cwd: options.folder }), error => error.code === 1);
});
