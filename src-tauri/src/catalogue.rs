//! Índice de ubicaciones. Los archivos originales se abren únicamente para lectura.
use crate::library::root;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

#[derive(Default)]
struct Monitor {
    watchers: HashMap<String, RecommendedWatcher>,
    online: HashSet<String>,
    cursor: i64,
}
static MONITOR: LazyLock<Mutex<Monitor>> = LazyLock::new(Default::default);
static DIRTY: LazyLock<Mutex<HashSet<PathBuf>>> = LazyLock::new(Default::default);

fn text(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}
fn stamp(t: SystemTime) -> i64 {
    t.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as i64
}
fn identity(path: &str) -> String {
    Sha256::digest(path.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn db(home: &Path) -> Result<Connection> {
    fs::create_dir_all(home)?;
    let c = Connection::open(home.join("multimedia.sqlite3"))?;
    c.busy_timeout(std::time::Duration::from_secs(5))?;
    c.execute_batch(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
        CREATE TABLE IF NOT EXISTS items (
          path TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, root TEXT NOT NULL,
          parent TEXT NOT NULL, kind INTEGER NOT NULL, bytes INTEGER NOT NULL,
          modified INTEGER NOT NULL, added INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS children ON items(parent);
        CREATE INDEX IF NOT EXISTS roots ON items(root);",
    )?;
    Ok(c)
}
fn kind(p: &Path) -> Option<i64> {
    match p.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "mp4" | "webm" | "m4v" => Some(2),
        "mp3" | "ogg" | "wav" | "m4a" | "flac" | "opus" | "aac" => Some(1),
        _ => None,
    }
}
fn clean_dir(path: &Path) -> Result<String> {
    if !path.is_absolute() || text(path).starts_with(r"\\") || !path.is_dir() {
        return Err("Selecciona una carpeta local disponible con su unidad de disco".into());
    }
    fs::read_dir(path)?;
    let absolute = text(&path.canonicalize()?);
    let name = absolute.strip_prefix(r"\\?\").unwrap_or(&absolute);
    if name.starts_with(r"UNC\") {
        return Err("Selecciona una carpeta local".into());
    }
    Ok(name.to_owned())
}
fn overlaps(a: &str, b: &str) -> bool {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    Path::new(&a).starts_with(&b) || Path::new(&b).starts_with(&a)
}
fn dirs(home: &Path, base: &Path) -> Result<(Vec<String>, Vec<String>)> {
    let file = home.join("biblioteca.json");
    let linked: Vec<String> = if file.exists() {
        serde_json::from_slice(&fs::read(file)?)?
    } else {
        vec![]
    };
    let mut all = linked.clone();
    all.push(text(&base.join("Biblioteca")));
    for line in fs::read_to_string(base.join("carpetas.txt"))
        .unwrap_or_default()
        .lines()
        .map(str::trim)
    {
        if Path::new(line).is_absolute() && !line.starts_with(r"\\") {
            all.push(line.to_owned());
        }
    }
    let mut unique = HashSet::new();
    all.retain(|s| unique.insert(s.to_lowercase()));
    Ok((linked, all))
}
fn save(home: &Path, linked: &[String]) -> Result<()> {
    let tmp = home.join("biblioteca.json.part");
    fs::write(&tmp, serde_json::to_vec(linked)?)?;
    fs::rename(tmp, home.join("biblioteca.json"))?;
    Ok(())
}
fn remove_branch(c: &Connection, path: &str) -> Result<()> {
    c.execute(
        "WITH RECURSIVE branch(p) AS (SELECT ?1 UNION ALL
        SELECT path FROM items JOIN branch ON parent=branch.p)
        DELETE FROM items WHERE path IN branch",
        [path],
    )?;
    Ok(())
}
fn put(
    c: &Connection,
    path: &str,
    root: &str,
    parent: &str,
    kind: i64,
    size: u64,
    changed: i64,
) -> Result<()> {
    // Tras localizar una unidad, sus ids se conservan por las listas y favoritos.
    // Si se vuelve a ocupar la ruta antigua, la nueva entrada necesita otro id.
    c.prepare_cached("INSERT INTO items VALUES(?1,
        CASE WHEN EXISTS(SELECT 1 FROM items WHERE id=?2 AND path<>?1)
             THEN lower(hex(randomblob(32))) ELSE ?2 END,?3,?4,?5,?6,?7,?8)
        ON CONFLICT(path) DO UPDATE SET parent=excluded.parent, root=excluded.root,
        kind=excluded.kind,bytes=excluded.bytes,modified=excluded.modified
        WHERE items.modified<>excluded.modified OR items.bytes<>excluded.bytes OR items.kind<>excluded.kind
        OR items.parent<>excluded.parent OR items.root<>excluded.root")?
        .execute(params![path,identity(path),root,parent,kind,size,changed,stamp(SystemTime::now())])?;
    Ok(())
}

// Cada directorio se reconcilia por separado. Ante una desconexión no se
// interpreta un error de lectura como una carpeta vacía.
fn reconcile(
    c: &Connection,
    root: &str,
    start: &Path,
    force: bool,
    dirty: &HashSet<PathBuf>,
) -> Result<()> {
    let changed_only = !force && dirty.contains(start);
    let mut pending = vec![start.to_owned()];
    while let Some(dir) = pending.pop() {
        let path = text(&dir);
        let modified = match fs::metadata(&dir).and_then(|m| m.modified()) {
            Ok(time) => stamp(time),
            Err(_) if dir != start => continue,
            Err(e) => return Err(e.into()),
        };
        let last: Option<i64> = c
            .query_row(
                "SELECT modified FROM items WHERE path=?1 AND kind=0",
                [&path],
                |r| r.get(0),
            )
            .optional()?;
        if !force && Some(modified) == last && !dirty.contains(&dir) {
            let mut s = c.prepare_cached("SELECT path FROM items WHERE parent=?1 AND kind=0")?;
            for sub in s.query_map([&path], |r| r.get::<_, String>(0))? {
                let sub = PathBuf::from(sub?);
                if sub.is_dir() {
                    pending.push(sub)
                } else if matches!(sub.try_exists(), Ok(false)) && dir.is_dir() {
                    remove_branch(c, &text(&sub))?;
                }
            }
            continue;
        }
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(_) if dir != start => continue,
            Err(e) => return Err(e.into()),
        };
        let mut known = c
            .prepare_cached("SELECT path FROM items WHERE parent=?1")?
            .query_map([&path], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<HashSet<_>>>()?;
        let parent = if path == root {
            String::new()
        } else {
            text(dir.parent().unwrap())
        };
        put(c, &path, root, &parent, 0, 0, modified)?;
        let mut complete = true;
        for entry in entries {
            let Ok(entry) = entry else {
                complete = false;
                continue;
            };
            let p = entry.path();
            let Ok(m) = entry.metadata() else {
                known.remove(&text(&p));
                continue;
            };
            let ty = m.file_type();
            if ty.is_symlink() {
                continue;
            }
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                if m.file_attributes() & 0x400 != 0 {
                    continue;
                }
            }
            if ty.is_dir() {
                let existing = known.remove(&text(&p));
                // Una señal de Windows afecta al directorio de la entrada.
                // Las subcarpetas ya conocidas reciben sus propias señales.
                if !existing || !changed_only || dirty.contains(&p) {
                    pending.push(p);
                }
            } else if ty.is_file() {
                if let Some(k) = kind(&p) {
                    let name = text(&p);
                    known.remove(&name);
                    put(c, &name, root, &path, k, m.len(), stamp(m.modified()?))?;
                }
            }
        }
        if !dir.is_dir() {
            return Err("Se desconectó la carpeta".into());
        }
        if !complete {
            continue;
        }
        for name in known {
            remove_branch(c, &name)?;
        }
    }
    Ok(())
}

impl Monitor {
    fn track(&mut self, all: &[String]) -> HashSet<String> {
        let live: HashSet<_> = all
            .iter()
            .filter(|p| Path::new(p).is_dir() && fs::read_dir(p).is_ok())
            .cloned()
            .collect();
        self.watchers.retain(|key, _| live.contains(key));
        for folder in &live {
            if self.watchers.contains_key(folder) {
                continue;
            }
            let path = PathBuf::from(folder);
            let fallback = path.clone();
            let watcher = notify::recommended_watcher(move |msg: notify::Result<notify::Event>| {
                if let Ok(mut set) = DIRTY.lock() {
                    match msg {
                        Ok(event) if event.kind.is_access() => {}
                        Ok(event) if !event.paths.is_empty() => {
                            for file in event.paths {
                                if let Some(parent) = file.parent() {
                                    set.insert(parent.to_owned());
                                }
                            }
                        }
                        _ => {
                            set.insert(fallback.clone());
                        }
                    }
                }
            });
            if let Ok(mut w) = watcher {
                if w.watch(&path, RecursiveMode::Recursive).is_ok() {
                    self.watchers.insert(folder.clone(), w);
                }
            }
        }
        let changed = live.symmetric_difference(&self.online).cloned().collect();
        self.online = live;
        changed
    }

    // Revisa un lote acotado para detectar también ediciones hechas con la app cerrada.
    fn check_batch(
        &mut self,
        c: &Connection,
        dirty: &mut HashSet<PathBuf>,
        limit: i64,
    ) -> Result<()> {
        let mut stmt=c.prepare("SELECT rowid,path,root,bytes,modified,kind FROM items WHERE rowid>?1 ORDER BY rowid LIMIT ?2")?;
        let mut rows = stmt.query([self.cursor, limit])?;
        let mut count = 0;
        while let Some(row) = rows.next()? {
            self.cursor = row.get(0)?;
            count += 1;
            let root: String = row.get(2)?;
            if !self.online.contains(&root) {
                continue;
            }
            let p = PathBuf::from(row.get::<_, String>(1)?);
            let is_dir = row.get::<_, i64>(5)? == 0;
            match p.metadata() {
                Ok(m)
                    if (is_dir || row.get::<_, u64>(3)? == m.len())
                        && row.get::<_, i64>(4)? == stamp(m.modified()?) => {}
                Ok(_) if is_dir => {
                    dirty.insert(p);
                }
                _ => {
                    if let Some(dir) = p.parent() {
                        dirty.insert(dir.to_owned());
                    }
                }
            }
        }
        if count < limit {
            self.cursor = 0;
        }
        Ok(())
    }
}

fn snapshot(
    c: &Connection,
    linked: &[String],
    all: &[String],
    live: &HashSet<String>,
) -> Result<Value> {
    let mut folders = vec![];
    let mut media = vec![];
    let mut stmt = c.prepare("SELECT path,id,root,parent,kind,bytes,modified,added FROM items")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let root: String = row.get(2)?;
        if !all.contains(&root) {
            continue;
        }
        let p: String = row.get(0)?;
        let name = Path::new(&p)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(&p);
        let k: i64 = row.get(4)?;
        let mut item = json!({"id":row.get::<_,String>(1)?,"name":name,"parent":row.get::<_,String>(3)?,
            "modified":row.get::<_,i64>(6)?,"added":row.get::<_,i64>(7)?,"available":live.contains(&root)});
        if k == 0 {
            item["path"] = json!(p);
            if root == p {
                item["linked"] = json!(linked.contains(&root));
            }
            folders.push(item);
        } else {
            item["video"] = json!(k == 2);
            item["bytes"] = json!(row.get::<_, u64>(5)?);
            media.push(item);
        }
    }
    for path in all {
        if !folders.iter().any(|d| d["path"] == *path)
            && (linked.contains(path) || live.contains(path))
        {
            folders.push(json!({"path":path,"id":identity(path),"parent":"","name":Path::new(path).file_name().unwrap_or_default().to_string_lossy(),
                "available":live.contains(path),"linked":linked.contains(path)}));
        }
    }
    Ok(Value::Object(
        [
            ("folders".into(), Value::Array(folders)),
            ("media".into(), Value::Array(media)),
        ]
        .into_iter()
        .collect(),
    ))
}

fn update(
    base: &Path,
    home: &Path,
    op: &str,
    dir: Option<PathBuf>,
    old: Option<String>,
) -> Result<Value> {
    let mut monitor = MONITOR.lock().map_err(|_| "Índice ocupado")?;
    let mut c = db(home)?;
    let (mut linked, mut all) = dirs(home, base)?;
    let requested = dir.as_deref().map(text).unwrap_or_default();
    let mut target = requested.clone();
    if matches!(op, "add" | "remove" | "locate") {
        if op == "remove" {
            linked.retain(|p| p != &requested);
        } else {
            target = clean_dir(Path::new(&requested))?;
            if all
                .iter()
                .any(|p| overlaps(&target, p) && (op != "locate" || Some(p) != old.as_ref()))
            {
                return Err(
                    "Esta carpeta ya está vinculada o se superpone con otra de la biblioteca."
                        .into(),
                );
            }
            if op == "locate" {
                let src = old.as_deref().ok_or("Falta ubicación anterior")?;
                let item = linked
                    .iter_mut()
                    .find(|p| p.as_str() == src)
                    .ok_or("Carpeta sin vincular")?;
                let tx = c.transaction()?;
                tx.execute("UPDATE items SET path=?1||substr(path,length(?2)+1),root=?1,
                    parent=CASE WHEN parent='' THEN '' ELSE ?1||substr(parent,length(?2)+1) END WHERE root=?2",params![target,src])?;
                *item = target.clone();
                save(home, &linked)?;
                tx.commit()?;
            } else {
                linked.push(target.clone());
            }
        }
        if op != "locate" {
            save(home, &linked)?;
        }
        all = dirs(home, base)?.1;
    }

    // La lectura inicial no espera a que Windows inicie los observadores.
    if op == "cached" {
        monitor.online = all
            .iter()
            .filter(|p| Path::new(p).is_dir())
            .cloned()
            .collect();
        return snapshot(&c, &linked, &all, &monitor.online);
    }
    let changed = monitor.track(&all);

    let before = c.total_changes();
    let mut dirty = std::mem::take(&mut *DIRTY.lock().map_err(|_| "Índice ocupado")?);
    let poll = matches!(op, "poll" | "quiet");
    if poll {
        monitor.check_batch(&c, &mut dirty, if op == "quiet" { 8 } else { 96 })?;
    }
    if poll && changed.is_empty() && dirty.is_empty() {
        return Ok(Value::Null);
    }
    let tx = c.transaction()?;
    let stale = tx
        .prepare("SELECT DISTINCT root FROM items")?
        .query_map([], |r| r.get::<_, String>(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for path in stale {
        if !all.contains(&path) {
            tx.execute("DELETE FROM items WHERE root=?1", [path])?;
        }
    }
    for folder in &all {
        if !monitor.online.contains(folder) {
            continue;
        }
        let root = Path::new(folder);
        let selected = Path::new(&target);
        if op == "refresh" && !target.is_empty() && selected.starts_with(root) {
            if selected == root
                || tx
                    .query_row(
                        "SELECT 1 FROM items WHERE path=?1 AND kind=0",
                        [&target],
                        |_| Ok(()),
                    )
                    .optional()?
                    .is_some()
            {
                reconcile(&tx, folder, selected, true, &dirty)?;
            }
        } else if !poll || changed.contains(folder) {
            reconcile(
                &tx,
                folder,
                root,
                op == "refresh" && target.is_empty()
                    || target == *folder
                    || changed.contains(folder),
                &dirty,
            )?;
        } else {
            for p in dirty.iter().filter(|p| p.starts_with(root) && p.is_dir()) {
                if p == root
                    || tx
                        .query_row(
                            "SELECT 1 FROM items WHERE path=?1 AND kind=0",
                            [text(p)],
                            |_| Ok(()),
                        )
                        .optional()?
                        .is_some()
                {
                    reconcile(&tx, folder, p, false, &dirty)?;
                }
            }
        }
    }
    tx.commit()?;
    if (poll || op == "verify") && changed.is_empty() && before == c.total_changes() {
        return Ok(Value::Null);
    }
    snapshot(&c, &linked, &all, &monitor.online)
}

pub fn home(app: &tauri::AppHandle) -> Result<PathBuf> {
    Ok(std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or(app.path().app_local_data_dir()?)
        .join("Seven7Him"))
}
#[tauri::command]
pub async fn catalogue(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    op: String,
    dir: Option<PathBuf>,
    old: Option<String>,
    output: tauri::ipc::Channel<String>,
) -> std::result::Result<(), String> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }

    let base = root(&app)?;
    let local = home(&app).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let data = update(&base, &local, &op, dir, old).map_err(|e| e.to_string())?;
        crate::library::send_index(output, data)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn media_access(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    id: String,
    action: String,
) -> std::result::Result<Value, String> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    tauri::async_runtime::spawn_blocking(move || -> Result<Value> {
        let c = Connection::open_with_flags(
            home(&app)?.join("multimedia.sqlite3"),
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )?;
        let (path, k): (String, i64) =
            c.query_row("SELECT path,kind FROM items WHERE id=?1", [&id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })?;
        let p = PathBuf::from(&path);
        if !p.exists() {
            return Err("Ubicación no disponible".into());
        }
        if action == "open" {
            let folder = if k == 0 {
                p.as_path()
            } else {
                p.parent().ok_or("Falta la carpeta")?
            };
            std::process::Command::new("explorer.exe")
                .arg(folder)
                .spawn()?;
            return Ok(Value::Null);
        }
        if k == 0 || kind(&p).is_none() || !p.is_file() || p.is_symlink() {
            return Err("Archivo no disponible".into());
        }
        let scope = app.asset_protocol_scope();
        scope.allow_file(&p)?;
        let mut cover = None;
        if k == 1 {
            for name in ["cover.jpg", "folder.jpg", "cover.png", "folder.png"] {
                let image = p.with_file_name(name);
                if !image.is_symlink() && image.is_file() && image.metadata()?.len() < 8_000_000 {
                    scope.allow_file(&image)?;
                    cover = Some(image);
                    break;
                }
            }
        }
        Ok(json!({"path":p,"cover":cover}))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn fixture() -> Result<PathBuf> {
        let path = std::env::temp_dir().join(format!(
            "seven7him-test-{}-{}",
            std::process::id(),
            SystemTime::now().duration_since(UNIX_EPOCH)?.as_nanos()
        ));
        fs::create_dir(&path)?;
        Ok(path)
    }

    fn cleanup(base: &Path) -> Result<()> {
        let dir = base.canonicalize()?;
        assert_eq!(
            dir.parent(),
            Some(std::env::temp_dir().canonicalize()?.as_path())
        );
        assert!(dir
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with(&format!("seven7him-test-{}-", std::process::id())));
        fs::remove_dir_all(dir)?;
        Ok(())
    }

    #[test]
    fn link_modify_disconnect_reconnect_locate_unlink() -> Result<()> {
        let base = fixture()?;
        let home = base.join("user");
        let usb = base.join("Camporí, Cañón");
        let detached = base.join("detached");
        let sub = usb.join("Karaokes");
        fs::create_dir_all(&sub)?;
        let first = sub.join("Jesús, señor.mp4");
        fs::write(&first, b"test")?;
        let edit = |op, dir: Option<&PathBuf>, old| update(&base, &home, op, dir.cloned(), old);
        let initial = edit("add", Some(&usb), None)?;
        let id = initial["media"][0]["id"].clone();
        assert!(id.is_string());
        assert!(edit("add", Some(&usb), None).is_err());
        assert!(edit("add", Some(&sub), None).is_err());
        assert_eq!(edit("cached", None, None)?["media"][0]["id"], id);
        fs::write(&first, b"test edited")?;
        assert_eq!(edit("poll", None, None)?["media"][0]["bytes"], 11);
        let second = sub.join("Himno 10.mp3");
        fs::write(&second, b"temporary")?;
        assert_eq!(
            edit("refresh", Some(&sub), None)?["media"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        fs::remove_file(second)?;
        assert_eq!(
            edit("refresh", None, None)?["media"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        fs::rename(&usb, &detached)?;
        assert_eq!(edit("poll", None, None)?["media"][0]["available"], false);
        fs::rename(&detached, &usb)?;
        assert_eq!(edit("poll", None, None)?["media"][0]["available"], true);
        let original = clean_dir(&usb)?;
        fs::rename(&usb, &detached)?;
        assert_eq!(
            edit("locate", Some(&detached), Some(original))?["media"][0]["id"],
            id
        );
        assert!(edit("remove", Some(&detached), None)?["media"]
            .as_array()
            .unwrap()
            .is_empty());
        assert_eq!(
            fs::read(detached.join(first.strip_prefix(&usb)?))?,
            b"test edited"
        );
        cleanup(&base)
    }

    #[test]
    #[ignore = "crea diez mil archivos vacíos en un directorio de prueba"]
    fn large_index() -> Result<()> {
        let base = fixture()?;
        let folder = base.join("test");
        fs::create_dir(&folder)?;
        for i in 1..=10000 {
            fs::File::create(folder.join(format!("Himno {i}.mp3")))?;
        }
        let root = clean_dir(&folder)?;
        let mut c = db(&base)?;
        let live = HashSet::from([root.clone()]);
        let linked = vec![root.clone()];
        for force in [true, false] {
            let start = Instant::now();
            let tx = c.transaction()?;
            reconcile(&tx, &root, Path::new(&root), force, &Default::default())?;
            tx.commit()?;
            let scan = start.elapsed();
            let rows = snapshot(&c, &linked, &linked, &live)?;
            assert_eq!(rows["media"].as_array().unwrap().len(), 10000);
            let payload = serde_json::to_vec(&rows)?;
            println!(
                "10000 force={force} index={scan:?} total={:?} bytes={}",
                start.elapsed(),
                payload.len()
            );
        }
        drop(c);
        cleanup(&base)
    }
}
