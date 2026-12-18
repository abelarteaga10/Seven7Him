const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const file = path.join(
  process.env.LOCALAPPDATA || os.homedir(),
  "Seven7Him",
  "biblioteca.json",
);
function folders() {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function picker() {
  if (process.platform !== "win32") throw Error("Usa la ruta manual");
  const script = `[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$d=New-Object Windows.Forms.FolderBrowserDialog
$d.Description='Selecciona una carpeta de música o videos'
$d.ShowNewFolderButton=$true
$w=New-Object Windows.Forms.Form
$w.TopMost=$true
try { if($d.ShowDialog($w) -eq 'OK'){[Console]::WriteLine($d.SelectedPath)} } finally {$d.Dispose();$w.Dispose()}`;
  return new Promise((resolve, reject) =>
    require("node:child_process").execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-STA",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { windowsHide: true },
      (err, out) => (err ? reject(err) : resolve(out.trim())),
    ),
  );
}
async function edit({ op, dir, old }) {
  if (op === "pick" || op === "locate") {
    dir = await picker();
    if (!dir) return;
    if (op === "pick") op = "add";
  }
  if (
    typeof dir !== "string" ||
    !path.isAbsolute(dir) ||
    dir.startsWith("\\\\")
  )
    throw Error("Ruta local inválida");
  dir = path.normalize(dir);
  const dirs = folders().filter((x) =>
    op === "remove" ? x !== dir : op !== "locate" || x !== old,
  );
  if (op === "add" || op === "locate") {
    const folded = (s) => path.resolve(s).toLowerCase() + path.sep;
    if (
      dirs.some(
        (x) =>
          folded(x).startsWith(folded(dir)) ||
          folded(dir).startsWith(folded(x)),
      )
    )
      throw Error("Carpeta duplicada");
    if (!fs.statSync(dir).isDirectory()) throw Error("No es una carpeta");
    dirs.push(dir);
  } else if (op !== "remove") throw Error();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(dirs));
  fs.renameSync(file + ".tmp", file);
}
module.exports = { folders, edit };
