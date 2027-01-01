import { lstat, link, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResults } from './import-gallery.mjs';

const scriptPath = fileURLToPath(import.meta.url);
const DEFAULT_GALLERIES = [
  { url: 'https://www.nerium-photographie.com/photo-grossesse-famille', name: 'grossesse-famille' },
  { url: 'https://www.nerium-photographie.com/portrait-couple', name: 'portrait-couple' },
];

// These callbacks are serialized by Puppeteer: keep them self-contained.
export function readEmbeddedGallery() {
  const matches = new Map();
  for (const script of document.querySelectorAll('script:not([src])')) {
    let json;
    try { json = JSON.parse(script.textContent); } catch { continue; }
    const data = json?.appsWarmupData?.['14271d6f-ba62-d045-549b-ab972ae1f70e'];
    if (!data || typeof data !== 'object') continue;
    for (const [key, value] of Object.entries(data)) {
      if (!key.endsWith('_galleryData') || !Array.isArray(value?.items)) continue;
      matches.set(key, {
        compId: key.replace(/_galleryData$/, ''),
        totalItemsCount: value.totalItemsCount,
        initialItems: value.items.map(item => ({
          itemId: item.itemId,
          mediaUrl: item.mediaUrl,
          orderIndex: item.orderIndex,
          width: item.metaData?.width,
          height: item.metaData?.height,
          fileName: item.metaData?.fileName,
          title: item.metaData?.title,
          alt: item.metaData?.alt,
        })),
      });
    }
  }
  if (matches.size !== 1) throw new Error('Une seule galerie Wix doit être identifiable sur la page.');
  return [...matches.values()][0];
}

export function scrollGallery(compId) {
  const gallery = [...document.querySelectorAll('[id^="pro-gallery"]')].find(el => el.id.includes(compId));
  if (!gallery) throw new Error('Conteneur de galerie Wix introuvable.');
  gallery.scrollTop += 2000;
  window.scrollBy(0, 2000);
}

export function readVisibleMedia(compId) {
  const gallery = [...document.querySelectorAll('[id^="pro-gallery"]')].find(el => el.id.includes(compId));
  if (!gallery) throw new Error('Conteneur de galerie Wix introuvable.');
  return [...gallery.querySelectorAll('img')].map(img => {
    const candidates = [img.currentSrc, img.getAttribute('src'), img.getAttribute('data-src')];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const url = new URL(candidate);
        if (url.hostname !== 'static.wixstatic.com') continue;
        const match = url.pathname.match(/^\/media\/([^/]+)/);
        if (match) return decodeURIComponent(match[1]);
      } catch { /* Ignore placeholders that are not Wix media URLs. */ }
    }
    return null;
  }).filter(Boolean);
}

export async function extractGalleryItems(page, gallery, { wait = ms => new Promise(resolve => setTimeout(resolve, ms)), maxScrolls = 50 } = {}) {
  const response = await page.goto(gallery.url, { waitUntil: 'networkidle2', timeout: 30000 });
  if (!response?.ok()) throw new Error(`Page inaccessible : ${gallery.name} (HTTP ${response?.status() ?? 'inconnu'}).`);
  await page.waitForSelector('[id^="pro-gallery"]', { timeout: 10000 });
  const data = await page.evaluate(readEmbeddedGallery);
  if (!Number.isInteger(data.totalItemsCount) || data.totalItemsCount < 1 || data.totalItemsCount > 10000 || data.initialItems.length > data.totalItemsCount) {
    throw new Error(`Nombre de photos invalide : ${gallery.name}.`);
  }
  const media = new Set(data.initialItems.map(item => item.mediaUrl));
  let idle = 0;
  for (let attempt = 0; media.size < data.totalItemsCount && attempt < maxScrolls && idle < 5; attempt++) {
    await page.evaluate(scrollGallery, data.compId);
    await wait(1000);
    const previous = media.size;
    for (const id of await page.evaluate(readVisibleMedia, data.compId)) media.add(id);
    idle = media.size === previous ? idle + 1 : 0;
  }
  if (media.size !== data.totalItemsCount) throw new Error(`Galerie incomplète : ${gallery.name} (${media.size}/${data.totalItemsCount}).`);
  const result = { name: gallery.name, mediaUrls: [...media], totalItemsCount: data.totalItemsCount, items: data.initialItems };
  validateResults({ [gallery.name]: result });
  return result;
}

function validateGalleries(galleries) {
  if (!Array.isArray(galleries) || !galleries.length) throw new Error('La liste des galeries est vide ou invalide.');
  const names = new Set();
  for (const gallery of galleries) {
    if (!gallery || typeof gallery.name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gallery.name) || gallery.name.length > 100 || names.has(gallery.name)) {
      throw new Error('Chaque galerie doit avoir un nom unique et valide.');
    }
    if (typeof gallery.url !== 'string' || !['http:', 'https:'].includes(new URL(gallery.url).protocol)) throw new Error('URL de galerie invalide.');
    names.add(gallery.name);
  }
}

async function assertNewOutput(path) {
  try { await lstat(path); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  throw new Error(`Le fichier existe déjà : ${path}. Choisir un nouveau fichier de sortie.`);
}

async function launchBrowser() {
  let puppeteer;
  try { ({ default: puppeteer } = await import('puppeteer')); }
  catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') throw new Error('Puppeteer est requis pour une extraction réelle : installer les dépendances du dossier scripts.');
    throw error;
  }
  return puppeteer.launch({ headless: true });
}

export async function extractGalleries({ galleries = DEFAULT_GALLERIES, outputPath = '/tmp/gallery_results.json', launch = launchBrowser, log = console.log, ...options } = {}) {
  validateGalleries(galleries);
  const output = resolve(outputPath);
  await assertNewOutput(output);
  const parent = await stat(dirname(output));
  if (!parent.isDirectory()) throw new Error('Le dossier de sortie est invalide.');
  const browser = await launch();
  const results = {};
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 10000 });
    for (const gallery of galleries) {
      log(`Extraction : ${gallery.name}`);
      results[gallery.name] = await extractGalleryItems(page, gallery, options);
    }
    validateResults(results);
  } finally {
    await browser.close();
  }
  const temporary = await mkdtemp(join(dirname(output), '.nerium-extract-'));
  try {
    const staging = join(temporary, 'results.json');
    await writeFile(staging, `${JSON.stringify(results, null, 2)}\n`, { flag: 'wx' });
    await link(staging, output);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  log(`Liste complète enregistrée : ${output}`);
  return results;
}

async function main(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help') {
      console.log('Usage : node scripts/extract_gallery.mjs [--config galeries.json] [--output nouvelle-liste.json]\nOutil historique Wix. La sortie doit être un nouveau fichier ; une extraction incomplète est refusée.');
      return;
    }
    if (arg !== '--config' && arg !== '--output') throw new Error(`Argument inconnu : ${arg}`);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`Valeur manquante pour ${arg}.`);
    if (arg === '--config') options.galleries = JSON.parse(await readFile(value, 'utf8'));
    else options.outputPath = value;
  }
  await extractGalleries(options);
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`Extraction interrompue : ${error.message}`);
    process.exitCode = 1;
  });
}
