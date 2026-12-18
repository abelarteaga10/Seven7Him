// node Crear-Instalador.cjs [--revisar]
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { numberedFiles } = require('./src-tauri/motor/media.cjs');

const root = __dirname;
const base = path.join(root, 'src-tauri');
const config = require('./src-tauri/tauri.conf.json');
const limit = 4_200_000_000; // https://jrsoftware.org/ishelp/topic_setup_diskspanning.htm
const pad = n => String(n).padStart(3, '0');
const size = bytes => bytes.toLocaleString('es-PE') + ' bytes';
const sum = files => files.reduce((total, file) => total + file.bytes, 0);

function run(command, args, cwd = root, capture = false) {
  const result = spawnSync(command, args, {
    cwd, windowsHide: true, encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw Error((result.stderr || '') + '\nFalló ' + path.basename(command) + ' (código ' + result.status + ').');
  }
  return result.stdout;
}

function inspectFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || (stat.size === 0 && file !== path.join(base, 'carpetas.txt')))
    throw Error('Archivo vacío o no válido: ' + file);
  const fd = fs.openSync(file, 'r');
  const header = Buffer.alloc(128);
  try {
    fs.readSync(fd, header, 0, header.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (header.toString('ascii').startsWith('version https://git-lfs.github.com/spec/'))
    throw Error('Falta el contenido de Git LFS: ' + file);
  if (/\.mp3$/i.test(file) && (stat.size < 128 ||
      !(header.toString('ascii', 0, 3) === 'ID3' || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0))))
    throw Error('Cabecera MP3 no válida: ' + file);
  return { file, bytes: stat.size };
}

function tree(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw Error('Revisa el enlace: ' + file);
    return entry.isDirectory() ? tree(file) : inspectFile(file);
  });
}

function collection(dir, catalog) {
  const folder = path.join(base, dir);
  const files = numberedFiles(folder);
  const missing = catalog.filter(h => !files[h.numero]).map(h => pad(h.numero));
  if (missing.length) throw Error('Faltan MP3 en ' + dir + ': ' + missing.join(', '));
  const names = new Set(Object.values(files).map(file => path.basename(file)));
  const extra = fs.readdirSync(folder).filter(n => /\.mp3$/i.test(n) && !names.has(n));
  if (extra.length) throw Error('MP3 sin número válido en ' + dir + ': ' + extra.join(', '));
  const entries = Object.values(files).map(inspectFile);
  console.log(dir + ' · ' + entries.length + ' MP3, ' + size(sum(entries)));
  for (const n of [2, 88, 98, 123]) console.log('  ' + path.basename(files[n]));
  return entries;
}

function inspect() {
  const catalog = require('./src/catalog.json');
  if (catalog.length !== 613 || catalog.some((h, i) => h.numero !== i + 1))
    throw Error('Revisa los números 001 a 613 de src/catalog.json.');
  const vocals = collection('audio', catalog);
  const tracks = collection('Instrumentales', catalog);
  const backgrounds = tree(path.join(base, 'fondos'));
  const engine = tree(path.join(base, 'motor'));
  const library = tree(path.join(base, 'Biblioteca'));
  for (const file of [
    'motor/node.exe', 'motor/LICENSE-node.txt', 'motor/server.cjs', 'motor/folders.cjs',
    'motor/media.cjs', 'motor/mobile.html', 'fondos/01_Cumbres_de_paz.mp4',
    'fondos/02_Aguas_de_reposo.mp4', 'fondos/03_Jardin_de_luz.mp4',
    'fondos/04_Mar_al_atardecer.mp4', 'fondos/05_Auroras_del_norte.mp4',
  ]) {
    if (!fs.existsSync(path.join(base, file))) throw Error('Falta ' + file);
  }
  for (const file of ['Aurora.webm', 'Ocaso.webm']) inspectFile(path.join(root, 'src', file));
  const raw = sum(vocals) + sum(tracks) + sum(backgrounds);
  const bytes = raw + sum(engine) + sum(library) +
    inspectFile(path.join(base, 'carpetas.txt')).bytes + inspectFile(path.join(base, 'Himnario.html')).bytes;
  console.log('Recursos para Inno Setup · ' + size(bytes));
  if (raw >= limit) throw Error('Los MP3 y fondos solos ya alcanzan el límite de ' + size(limit) + ' para un EXE.');
  return { bytes };
}

function findCompiler() {
  const candidates = [
    process.env.ISCC,
    ...[process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)'],
      path.join(process.env.LOCALAPPDATA || '', 'Programs')].filter(Boolean)
      .map(dir => path.join(dir, 'Inno Setup 7', 'ISCC.exe')),
    'ISCC.exe',
  ];
  for (const cmd of new Set(candidates.filter(Boolean))) {
    const result = spawnSync(cmd, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (result.status === 0 && /^7\./.test(result.stdout.trim())) {
      console.log('Inno Setup ' + result.stdout.trim() + ' · ' + cmd);
      return cmd;
    }
  }
  throw Error('No se encontró Inno Setup 7. Puedes indicar la ruta completa de ISCC.exe en la variable ISCC.');
}

function checkX64(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const header = Buffer.alloc(4096);
    fs.readSync(fd, header, 0, header.length, 0);
    const pe = header.readUInt32LE(60);
    if (header.toString('ascii', 0, 2) !== 'MZ' || pe > header.length - 6 ||
        header.readUInt32LE(pe) !== 0x4550 || header.readUInt16LE(pe + 4) !== 0x8664)
      throw Error('Se esperaba un ejecutable Windows x64: ' + file);
  } finally {
    fs.closeSync(fd);
  }
}

function build() {
  const compiler = findCompiler();
  const cli = path.join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
  if (!fs.existsSync(cli)) throw Error('Ejecuta npm ci en la carpeta del proyecto.');
  if (config.bundle.resources?.length)
    throw Error('Tauri copiaría los recursos al directorio de compilación. Revisa bundle.resources.');
  const { version } = config;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Versión de Tauri inválida.');
  const metadata = JSON.parse(run('cargo', ['metadata', '--locked', '--no-deps', '--format-version=1'], base, true));
  const exe = path.join(metadata.target_directory, 'release', 'seven7him.exe');
  console.log('Compilando Seven7Him ' + version + ' con Tauri --no-bundle...');
  run(process.execPath, [cli, 'build', '--no-bundle', '--ci', '--', '--locked']);
  checkX64(exe);
  run(process.execPath, ['mobile.mjs']);
  run(process.execPath, ['portable.mjs']);
  const { bytes } = inspect();
  const output = path.join(root, 'Instalador-Seven7Him-' + version);
  const name = 'Seven7Him-' + version + '-x64.exe';
  fs.mkdirSync(output, { recursive: true });
  const disk = fs.statfsSync(output);
  if (disk.bavail * disk.bsize < Math.min(limit, bytes + fs.statSync(exe).size))
    throw Error('Espacio insuficiente en la unidad de salida para generar el EXE.');
  // ISCC lee los originales. Solo el instalador nuevo se escribe en esta carpeta
  // temporal, para conservar la última compilación válida si falla la siguiente.
  const stage = fs.mkdtempSync(path.join(output, '.inno-'));
  try {
    console.log('Empaquetando el EXE y los recursos directamente con Inno Setup 7...');
    run(compiler, ['--quiet', '--output-dir=' + stage, '--define=AppVersion=' + version,
      '--define=AppExe=' + exe, 'Seven7Him.iss']);
    const file = path.join(stage, name);
    if (fs.readdirSync(stage).length !== 1 || !fs.existsSync(file))
      throw Error('Inno Setup no produjo el EXE único esperado.');
    checkX64(file);
    const length = fs.statSync(file).size;
    if (length > limit) throw Error('El EXE supera el límite de ' + size(limit) + '.');
    const final = path.join(output, name);
    fs.renameSync(file, final);
    console.log('\nLISTO · ' + size(length) + ' · margen ' + size(limit - length));
    console.log('Distribuye únicamente este archivo:\n' + final);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}

try {
  if (process.argv.includes('--revisar')) inspect();
  else build();
} catch (error) {
  console.error('\n' + error.message);
  process.exitCode = 1;
}
