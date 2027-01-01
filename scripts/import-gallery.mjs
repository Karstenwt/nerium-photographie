import { lstat, link, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const scriptPath = fileURLToPath(import.meta.url);
const defaultOutput = resolve(dirname(scriptPath), '../public/assets/images/portfolio');
const MAX_DOWNLOAD_BYTES = 32 * 1024 * 1024;
const GALLERY_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MEDIA_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.~-]*\.(?:jpe?g|png|webp|avif)$/i;

async function optionalStat(path) {
  try { return await lstat(path); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function checkDirectory(path) {
  const info = await optionalStat(path);
  if (info && (!info.isDirectory() || info.isSymbolicLink())) {
    throw new Error(`Le dossier doit être un répertoire ordinaire : ${path}`);
  }
}

async function existsPhoto(path) {
  const info = await optionalStat(path);
  if (info && (!info.isFile() || info.isSymbolicLink())) {
    throw new Error(`Destination refusée : ${path}`);
  }
  return Boolean(info);
}

export function validateResults(results) {
  if (!results || typeof results !== 'object' || Array.isArray(results) || !Object.keys(results).length) {
    throw new Error('La liste des galeries est vide ou invalide.');
  }
  const photos = [];
  for (const [name, gallery] of Object.entries(results)) {
    if (!GALLERY_NAME.test(name) || name.length > 100) throw new Error(`Nom de galerie invalide : ${name}`);
    if (!gallery || typeof gallery !== 'object' || Array.isArray(gallery)) throw new Error(`Galerie invalide : ${name}`);
    const media = gallery.mediaUrls ?? gallery.items?.map(item => item?.mediaUrl);
    if (!Array.isArray(media) || !media.length || media.length > 10000) throw new Error(`Liste de photos invalide : ${name}`);
    const expected = gallery.totalItemsCount ?? media.length;
    if (!Number.isInteger(expected) || expected !== media.length) {
      throw new Error(`Galerie incomplète : ${name} (${media.length}/${expected}). Aucun import effectué.`);
    }
    if (new Set(media).size !== media.length) throw new Error(`Photos en double dans ${name}.`);
    media.forEach((id, index) => {
      if (typeof id !== 'string' || id.length > 512 || !MEDIA_NAME.test(id)) throw new Error(`Identifiant de photo invalide dans ${name}.`);
      const resource = encodeURIComponent(id);
      const url = `https://static.wixstatic.com/media/${resource}${id.includes('~mv2') ? `/v1/fit/w_2400,h_2400,q_90/${resource}` : ''}`;
      photos.push({ gallery: name, file: `${name}-${String(index + 1).padStart(2, '0')}.avif`, url });
    });
  }
  return photos;
}

async function downloadImage(url, fetchImpl) {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Téléchargement refusé (HTTP ${response.status}).`);
  }
  if (Number(response.headers.get('content-length')) > MAX_DOWNLOAD_BYTES) {
    await response.body?.cancel();
    throw new Error('Photo trop volumineuse.');
  }
  if (!response.body) throw new Error('Téléchargement vide.');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > MAX_DOWNLOAD_BYTES) {
      throw new Error('Photo trop volumineuse.');
    }
    chunks.push(Buffer.from(chunk));
  }
  if (!bytes) throw new Error('Téléchargement vide.');
  return Buffer.concat(chunks);
}

async function importPhoto(photo, outputRoot, fetchImpl) {
  const folder = join(outputRoot, photo.gallery);
  const target = join(folder, photo.file);
  await checkDirectory(outputRoot);
  await checkDirectory(folder);
  if (await existsPhoto(target)) return 'skipped';
  await mkdir(folder, { recursive: true });
  if (dirname(await realpath(folder)) !== await realpath(outputRoot)) throw new Error('Destination hors du dossier d’import.');
  const temporary = await mkdtemp(join(folder, '.nerium-import-'));
  try {
    const source = await downloadImage(photo.url, fetchImpl);
    const converted = await sharp(source, { limitInputPixels: 40_000_000 })
      .autoOrient()
      .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb')
      .avif({ quality: 60, effort: 4 })
      .toBuffer();
    // Decode the complete result before exposing it in the gallery.
    await sharp(converted).raw().toBuffer();
    const staging = join(temporary, 'photo.avif');
    await writeFile(staging, converted, { flag: 'wx' });
    try {
      // A hard link publishes the complete file atomically, without replacing an existing name.
      await link(staging, target);
      return 'imported';
    } catch (error) {
      if (error.code === 'EEXIST') {
        await existsPhoto(target);
        return 'skipped';
      }
      throw error;
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function importGalleries({ inputPath, outputRoot = defaultOutput, apply = false, fetchImpl = fetch, log = console.log }) {
  const input = await readFile(inputPath, 'utf8');
  if (Buffer.byteLength(input) > 1024 * 1024) throw new Error('La liste dépasse 1 Mio.');
  // Validate the complete manifest and every destination before creating any directory.
  const photos = validateResults(JSON.parse(input));
  const root = resolve(outputRoot);
  await checkDirectory(root);
  const pending = [];
  const report = { planned: photos.length, imported: 0, skipped: 0, failed: 0, dryRun: !apply };
  for (const photo of photos) {
    await checkDirectory(join(root, photo.gallery));
    if (await existsPhoto(join(root, photo.gallery, photo.file))) report.skipped++;
    else pending.push(photo);
  }
  log(`${apply ? 'Import' : 'Simulation'} : ${pending.length} nouvelle(s) photo(s), ${report.skipped} fichier(s) conservé(s).`);
  if (!apply) return report;

  let index = 0;
  const worker = async () => {
    while (index < pending.length) {
      const photo = pending[index++];
      try {
        const result = await importPhoto(photo, root, fetchImpl);
        report[result]++;
      } catch (error) {
        report.failed++;
        log(`ÉCHEC ${photo.file} : ${error.message}`);
      }
    }
  };
  await Promise.all([worker(), worker()]);
  return report;
}

async function main(args) {
  const options = { inputPath: '/tmp/gallery_results.json' };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help') {
      console.log('Usage : scripts/download_and_convert.sh [--input fichier.json] [--output dossier] [--apply]\nSimulation par défaut. --apply importe les nouvelles photos sans écraser les fichiers existants.');
      return;
    }
    if (arg === '--apply') options.apply = true;
    else if (arg === '--input' || arg === '--output') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(`Valeur manquante pour ${arg}.`);
      options[arg === '--input' ? 'inputPath' : 'outputRoot'] = value;
    } else throw new Error(`Argument inconnu : ${arg}`);
  }
  const report = await importGalleries(options);
  console.log(`${report.dryRun ? 'Simulation terminée' : 'Import terminé'} : ${report.imported} importée(s), ${report.skipped} conservée(s), ${report.failed} échec(s).`);
  if (report.dryRun) console.log('Aucun téléchargement ni écriture. Ajouter --apply pour importer.');
  if (report.failed) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`Import interrompu : ${error.message}`);
    process.exitCode = 1;
  });
}
