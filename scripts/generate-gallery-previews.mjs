import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = join(root, 'public');
const pagesRoot = join(root, 'src/app/(public)/portfolio');
const manifestPath = join(root, 'src/data/gallery-previews.json');
const recipe = `1200x800:cover:centre:webp85:srgb:sharp${sharp.versions.sharp}`;
const smallRecipe = `480x320:cover:centre:webp85:srgb:sharp${sharp.versions.sharp}`;

// Keep conversion work bounded while the development server is running.
sharp.concurrency(1);

async function optionalJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  try {
    await writeFile(temporary, content);
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

const directories = new Set();
for (const path of await readdir(pagesRoot, { recursive: true })) {
  if (!path.endsWith('page.js')) continue;
  const code = await readFile(join(pagesRoot, path), 'utf8');
  if (!code.includes('@/components/Lightbox') && !code.includes('@/components/Gallery')) continue;
  for (const match of code.matchAll(/\/assets\/images\/portfolio\/([a-z0-9-]+)\//g)) {
    directories.add(match[1]);
  }
}
if (!directories.size) throw new Error('Aucune galerie identifiée.');

const inputs = [];
for (const directory of [...directories].sort()) {
  const folder = join(publicRoot, 'assets/images/portfolio', directory);
  for (const file of (await readdir(folder)).sort()) {
    if (file.endsWith('.avif')) inputs.push(join(folder, file));
  }
}

const previous = await optionalJson(manifestPath);
const images = {};
let index = 0;
let completed = 0;
let generated = 0;
let originalBytes = 0;
let previewBytes = 0;

async function worker() {
  while (index < inputs.length) {
    const input = inputs[index++];
    const source = `/${relative(publicRoot, input).split('\\').join('/')}`;
    const preview = source.replace('/portfolio/', '/gallery-previews/').replace(/\.avif$/, '.webp');
    const output = join(publicRoot, preview.slice(1));
    const buffer = await readFile(input);
    const sourceHash = createHash('sha256').update(buffer).digest('hex');
    originalBytes += buffer.length;
    let updated = false;
    let cached = previous[source];
    if (cached?.sourceHash === sourceHash && cached.recipe === recipe) {
      try {
        const file = await stat(output);
        if (file.size !== cached.previewBytes) cached = null;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        cached = null;
      }
    } else {
      cached = null;
    }
    if (cached) {
      images[source] = { ...cached };
      previewBytes += cached.previewBytes;
    } else {
      const metadata = await sharp(buffer).metadata();
      const originalSize = metadata.autoOrient || metadata;
      const { data, info } = await sharp(buffer)
        .autoOrient()
        .resize({ width: 1200, height: 800, fit: 'cover', position: 'centre', withoutEnlargement: true })
        .toColourspace('srgb')
        .webp({ quality: 85, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      await writeAtomic(output, data);
      images[source] = {
        width: originalSize.width,
        height: originalSize.height,
        preview,
        previewWidth: info.width,
        previewHeight: info.height,
        previewBytes: data.length,
        sourceHash,
        recipe,
      };
      previewBytes += data.length;
      updated = true;
    }
    const image = images[source];
    const smallPreview = preview.replace(/\.webp$/, '-480.webp');
    const smallOutput = join(publicRoot, smallPreview.slice(1));
    let smallCached = image.smallRecipe === smallRecipe;
    if (smallCached) {
      try {
        smallCached = (await stat(smallOutput)).size === image.smallPreviewBytes;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        smallCached = false;
      }
    }
    if (!smallCached) {
      const { data, info } = await sharp(buffer)
        .autoOrient()
        .resize({ width: 480, height: 320, fit: 'cover', position: 'centre', withoutEnlargement: true })
        .toColourspace('srgb')
        .webp({ quality: 85, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      await writeAtomic(smallOutput, data);
      Object.assign(image, {
        smallPreview,
        smallPreviewWidth: info.width,
        smallPreviewHeight: info.height,
        smallPreviewBytes: data.length,
        smallRecipe,
      });
      updated = true;
    }
    previewBytes += image.smallPreviewBytes;
    if (updated) generated += 1;
    completed += 1;
    if (completed % 50 === 0 || completed === inputs.length) {
      console.log(`${completed}/${inputs.length} aperçus prêts`);
    }
  }
}

await Promise.all([worker(), worker()]);
const sorted = Object.fromEntries(Object.entries(images).sort(([a], [b]) => a.localeCompare(b)));
await writeAtomic(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`${generated} jeux d’aperçus générés, ${inputs.length - generated} réutilisés. Originaux : ${(originalBytes / 1048576).toFixed(1)} Mio ; aperçus : ${(previewBytes / 1048576).toFixed(1)} Mio.`);
