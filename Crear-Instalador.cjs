// Seven7Him 4.0.1 para Windows. Uso desde la raíz del proyecto:
// node Crear-Instalador.cjs             genera el instalador y Contenido
// node Crear-Instalador.cjs --revisar   solo comprueba nombres y tamaños
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
const sizeText = bytes => (bytes / MiB).toFixed(1) + ' MiB';
const json = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const sum = items => items.reduce((bytes, item) => bytes + item.bytes, 0);
const numberText = number => String(number).padStart(3, '0');

function filesIn(base, folder) {
  const files = [];
  for (const entry of fs.readdirSync(path.join(base, folder), { withFileTypes: true })) {
    const relative = path.posix.join(folder, entry.name);
    const source = path.join(base, relative);
    if (entry.isSymbolicLink()) throw new Error('Revisa el enlace en ' + source);
    if (entry.isDirectory()) files.push(...filesIn(base, relative));
    if (entry.isFile()) files.push({ source, relative, bytes: fs.statSync(source).size });
  }
  return files;
}

function selectSongs(catalog, files) {
  const groups = new Map();
  for (const item of files) {
    const name = path.basename(item.source);
    const match = /^\s*0*(\d{1,3})(?!\d).*\.mp3$/i.exec(name);
    if (!match || path.posix.dirname(item.relative) !== 'audio') continue;
    const id = Number(match[1]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  const songs = [];
  const errors = [];
  const seen = new Set();
  for (const hymn of catalog) {
    const id = hymn.numero;
    const expected = hymn.audio.split(/[\\/]/).pop();
    if (!Number.isInteger(id) || id < 1 || id > 613 || seen.has(id) ||
        !expected.startsWith(numberText(id)) || !/^[\w .-]+\.mp3$/i.test(expected)) {
      throw new Error('Entrada inesperada en src/catalog.json para ' + id);
    }
    seen.add(id);
    const choices = groups.get(id) || [];
    // Si quedaron el original del catálogo y una nueva versión numerada, prima la nueva.
    const modern = choices.filter(item => path.basename(item.source).toLowerCase() !== expected.toLowerCase());
    const selected = modern.length === 1 ? modern[0] : choices.length === 1 ? choices[0] : null;
    if (!selected) {
      const list = choices.map(item => path.basename(item.source)).join(' | ');
      errors.push(numberText(id) + (list ? ' tiene varias versiones nuevas: ' + list : ' falta en src-tauri/audio'));
      continue;
    }
    if (!selected.bytes) errors.push('Archivo vacío: ' + selected.source);
    songs.push({ ...selected, relative: 'audio/' + expected });
  }
  if (seen.size !== 613) throw new Error('Se esperaba el catálogo de 613 himnos.');
  if (errors.length) throw new Error(errors.join('\n') + '\nRevisa estos números antes de compilar.');
  console.log('Cantados elegidos: ' + songs.length + ' (' + sizeText(sum(songs)) + ')');
  console.log('Archivos de audio omitidos (sobrantes o no reconocidos): ' + (files.length - songs.length));
  const sample = songs.find(item => item.relative.startsWith('audio/098'));
  console.log('098: ' + path.basename(sample.source) + ' -> ' + sample.relative);
  return songs;
}

function inspect(root) {
  const base = path.join(root, 'src-tauri');
  const config = json(path.join(base, 'tauri.conf.json'));
  const expected = ['audio/*', 'Instrumentales/*', 'Biblioteca/*', 'fondos/*', 'motor/*', 'carpetas.txt'];
  const resources = config.bundle.resources;
  if (!Array.isArray(resources) || expected.length !== resources.length ||
      !expected.every(item => resources.includes(item)) || config.bundle.windows?.nsis?.installerHooks) {
    throw new Error('La configuración de recursos difiere de Seven7Him 4.0.1. Revisa src-tauri/tauri.conf.json.');
  }
  const audio = filesIn(base, 'audio');
  const extra = [...filesIn(base, 'Instrumentales'), ...filesIn(base, 'Biblioteca')];
  const core = [...filesIn(base, 'motor'), ...filesIn(base, 'fondos')];
  const coreSize = sum(core) + fs.statSync(path.join(base, 'carpetas.txt')).size;
  const total = coreSize + sum(extra) + sum(audio);
  console.log('Audio original de la carpeta: ' + sizeText(sum(audio)));
  console.log('Instrumentales y Biblioteca: ' + sizeText(sum(extra)));
  console.log('Motor, fondos y configuración: ' + sizeText(coreSize));
  console.log('Total de recursos antes de ajustar: ' + sizeText(total));
  if (total >= 2 * GiB) console.log('El contenido supera o alcanza 2 GiB antes de empaquetarlo.');
  const songs = selectSongs(json(path.join(root, 'src', 'catalog.json')), audio);
  // Omitimos del EXE los cantados y, si son voluminosas, también las otras dos colecciones.
  const separateExtra = coreSize + sum(extra) > 900 * MiB;
  const payload = separateExtra ? [...songs, ...extra] : songs;
  const bundled = separateExtra ? ['fondos/*', 'motor/*', 'carpetas.txt'] : resources.filter(x => x !== 'audio/*');
  console.log('Recursos para NSIS: ' + sizeText(coreSize + (separateExtra ? 0 : sum(extra))));
  console.log('Carpeta Contenido: ' + sizeText(sum(payload)));
  return { payload, bundled, config, base };
}

// La lista de archivos se compila dentro del instalador. Solo se copian las rutas previstas.
function hooks(payload) {
  const windows = name => name.replaceAll('/', '\\').replaceAll('$', () => '$$');
  const check = [], copy = [], remove = [], folders = new Set();
  for (const { relative, bytes } of payload) {
    if (relative.length > 700 || /["\r\n:]/.test(relative) || bytes >= 2 * GiB) {
      throw new Error('Revisa la ruta o el tamaño individual del archivo ' + relative);
    }
    const name = windows(relative);
    let folder = path.posix.dirname(relative);
    while (folder !== '.') {
      folders.add(windows(folder));
      folder = path.posix.dirname(folder);
    }
    check.push('  StrCpy $R0 "' + name + '"', '  StrCpy $R1 ' + bytes, '  !insertmacro S7H_Verificar');
    copy.push('  StrCpy $R0 "' + name + '"', '  !insertmacro S7H_Copiar');
    remove.push('  Delete "$INSTDIR\\' + name + '"');
  }
  const ordered = [...folders].sort((a,b) => a.length - b.length);
  return [
    '!macro S7H_Verificar',
    '  ClearErrors',
    '  FileOpen $R2 "$EXEDIR\\Contenido\\$R0" r',
    '  IfErrors s7h_missing',
    '  FileSeek $R2 0 END $R3',
    '  FileClose $R2',
    '  StrCmp $R3 $R1 +2',
    '  Goto s7h_missing',
    '!macroend',
    '!macro S7H_Copiar',
    '  StrCpy $R2 "$EXEDIR\\Contenido\\$R0"',
    '  StrCpy $R3 "$INSTDIR\\$R0"',
    "  System::Call 'kernel32::CopyFileW(w R2, w R3, i 0) i.R4'",
    '  StrCmp $R4 0 s7h_failed',
    '!macroend',
    '!macro NSIS_HOOK_PREINSTALL',
    '  Push $R0', '  Push $R1', '  Push $R2', '  Push $R3', '  Push $R4',
    '  DetailPrint "Comprobando los archivos de Seven7Him..."',
    ...check,
    ...ordered.map(folder => '  CreateDirectory "$INSTDIR\\' + folder + '"'),
    '  DetailPrint "Copiando la musica de Seven7Him..."',
    ...copy,
    '  Goto s7h_done',
    '  s7h_missing:',
    '  MessageBox MB_OK|MB_ICONSTOP "Falta o esta incompleto Contenido\\$R0. Extrae toda la carpeta junto al instalador." /SD IDOK',
    '  Abort',
    '  s7h_failed:',
    '  MessageBox MB_OK|MB_ICONSTOP "Error al copiar $R0. Revisa el espacio libre y cierra Seven7Him." /SD IDOK',
    '  Abort',
    '  s7h_done:',
    '  Pop $R4', '  Pop $R3', '  Pop $R2', '  Pop $R1', '  Pop $R0',
    '  ClearErrors',
    '!macroend',
    '!macro NSIS_HOOK_PREUNINSTALL',
    ...remove,
    ...ordered.reverse().map(folder => '  RMDir "$INSTDIR\\' + folder + '"'),
    '  ClearErrors',
    '!macroend',
    ''
  ].join('\r\n');
}

function hash(file) {
  const digest = createHash('sha256');
  const buffer = Buffer.allocUnsafe(MiB);
  const fd = fs.openSync(file, 'r');
  try {
    let bytes;
    while ((bytes = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      digest.update(buffer.subarray(0, bytes));
    }
    return digest.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

function copyFiles(payload, output) {
  for (const item of payload) {
    const target = path.join(output, 'Contenido', item.relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(item.source, target, fs.constants.COPYFILE_EXCL);
    if (fs.statSync(target).size !== item.bytes || hash(target) !== hash(item.source)) {
      throw new Error('Error de verificación: ' + item.relative);
    }
  }
}

function build(root, plan) {
  const { base, payload, bundled, config } = plan;
  const cli = path.join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
  if (!fs.existsSync(cli)) throw new Error('Ejecuta npm ci en la carpeta del proyecto.');
  const temp = fs.mkdtempSync(path.join(root, 'temporal-nsis-'));
  try {
    const hookPath = path.join(temp, 'contenido.nsh');
    fs.writeFileSync(hookPath, '\uFEFF' + hooks(payload));
    const settings = path.join(temp, 'instalador.json');
    const nsis = { installerHooks: hookPath.replaceAll('\\', '/'), compression: 'zlib' };
    fs.writeFileSync(settings, JSON.stringify({ bundle: { resources: bundled, windows: { nsis } } }));
    const started = Date.now();
    const result = spawnSync(process.execPath, [cli, 'build', '--bundles', 'nsis', '--config', settings],
      { cwd: root, stdio: 'inherit', env: { ...process.env, TEMP: temp, TMP: temp } });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Falló la compilación. Revisa el mensaje de Tauri de arriba.');
    const target = process.env.CARGO_TARGET_DIR ? path.resolve(base, process.env.CARGO_TARGET_DIR) : path.join(base, 'target');
    const dir = path.join(target, 'release', 'bundle', 'nsis');
    const installer = fs.readdirSync(dir).find(name =>
      name.endsWith('_' + config.version + '_x64-setup.exe') && fs.statSync(path.join(dir, name)).mtimeMs >= started - 2000);
    if (!installer) throw new Error('Revisa la carpeta de salida x64 de Tauri en ' + dir);
    const exe = path.join(dir, installer);
    const header = Buffer.alloc(MiB);
    const descriptor = fs.openSync(exe, 'r');
    try {
      fs.readSync(descriptor, header, 0, header.length, 0);
    } finally {
      fs.closeSync(descriptor);
    }
    if (!header.includes(Buffer.from('NullsoftInst'))) throw new Error('El archivo generado no tiene cabecera NSIS.');
    const stamp = new Date().toISOString().replace(/[^0-9]/g, '');
    const output = path.join(root, 'Instalador-Seven7Him-' + stamp);
    const stage = path.join(temp, 'salida');
    console.log('Copiando y comprobando la música...');
    copyFiles(payload, stage);
    fs.copyFileSync(exe, path.join(stage, installer));
    fs.renameSync(stage, output);
    console.log('\nLISTO: ' + output);
    console.log('Distribuye juntos el EXE y Contenido. Ejecuta el EXE desde esa carpeta.');
    if (process.platform === 'win32') {
      const explorer = spawn('explorer.exe', [output], { detached: true, stdio: 'ignore' });
      explorer.on('error', () => console.log('Abre la carpeta indicada arriba.'));
      explorer.unref();
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (require.main === module) {
  try {
    const root = process.cwd();
    if (!fs.existsSync(path.join(root, 'src-tauri', 'tauri.conf.json'))) {
      throw new Error('Abre PowerShell en la carpeta que contiene package.json y src-tauri.');
    }
    const plan = inspect(root);
    if (!process.argv.includes('--revisar')) build(root, plan);
  } catch (error) {
    console.error('\n' + error.message);
    process.exitCode = 1;
  }
}
module.exports = { inspect, hooks, copyFiles, build };
