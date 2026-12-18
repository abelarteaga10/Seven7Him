use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Manager;

static INDEX_LOCK: Mutex<()> = Mutex::new(());

pub fn root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")))
    } else {
        app.path().resource_dir().map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub async fn pick_folder(window: tauri::WebviewWindow) -> Result<Option<PathBuf>, String> {
    if window.label() != "main" {
        return Err("Solo la ventana principal puede vincular carpetas".into());
    }
    let dialog = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("Selecciona una carpeta de música o videos");
    Ok(dialog.pick_folder().await.map(|f| f.path().to_owned()))
}

#[tauri::command]
pub async fn landscape(app: tauri::AppHandle, id: String) -> Result<tauri::ipc::Response, String> {
    if !matches!(
        id.as_str(),
        "01_Cumbres_de_paz"
            | "02_Aguas_de_reposo"
            | "03_Jardin_de_luz"
            | "04_Mar_al_atardecer"
            | "05_Auroras_del_norte"
    ) {
        return Err("Fondo desconocido".into());
    }
    let file = root(&app)?.join("fondos").join(format!("{id}.mp4"));
    let bytes = tauri::async_runtime::spawn_blocking(move || fs::read(file))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[derive(Default)]
struct Index {
    tracks: BTreeMap<u16, PathBuf>,
    media: Vec<Value>,
    seen: HashSet<(PathBuf, bool)>,
}

impl Index {
    fn walk(&mut self, app: &tauri::AppHandle, base: &Path, dir: &Path, instrumental: bool) {
        let Ok(entries) = fs::read_dir(dir) else {
            return;
        };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            let path = entry.path();
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                self.walk(app, base, &path, instrumental);
                continue;
            }
            if !kind.is_file() {
                continue;
            }
            let ext = path
                .extension()
                .unwrap_or_default()
                .to_string_lossy()
                .to_ascii_lowercase();
            let video = match ext.as_str() {
                "mp4" | "webm" | "m4v" => true,
                "mp3" | "ogg" | "wav" | "m4a" | "flac" | "opus" | "aac" => false,
                _ => continue,
            };
            if !self.seen.insert((path.clone(), instrumental)) {
                continue;
            }
            if app.asset_protocol_scope().allow_file(&path).is_err() {
                continue;
            }
            if instrumental {
                if video {
                    continue;
                }
                if let Some(number) = hymn_number(&entry.file_name().to_string_lossy()) {
                    self.tracks.entry(number).or_insert(path);
                }
            } else {
                let digest = Sha256::digest(path.to_string_lossy().as_bytes());
                let id: String = digest.iter().map(|b| format!("{b:02x}")).collect();
                let name = path.strip_prefix(base).unwrap_or(&path);
                self.media
                    .push(json!({"id":id, "path":path, "name":name, "video":video}));
            }
        }
    }
}

fn hymn_number(name: &str) -> Option<u16> {
    // Usa el primer grupo numérico, también en «Himno 0123» o «Instrumental-123».
    let number = name
        .rsplit_once('.')
        .map_or(name, |(stem, _)| stem)
        .split(|c: char| !c.is_ascii_digit())
        .find(|part| !part.is_empty())?
        .parse()
        .ok()?;
    (1..=613).contains(&number).then_some(number)
}

fn scan(app: tauri::AppHandle, op: String, dir: Option<PathBuf>) -> Result<Value, String> {
    let _guard = INDEX_LOCK.lock().map_err(|e| e.to_string())?;
    let base = root(&app)?;
    let local = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or(app.path().app_local_data_dir().map_err(|e| e.to_string())?)
        .join("Seven7Him");
    let config = local.join("biblioteca.json");
    let mut dirs: Vec<PathBuf> = if config.exists() {
        let bytes = fs::read(&config).map_err(|e| e.to_string())?;
        serde_json::from_slice(&bytes).map_err(|e| format!("Revisa biblioteca.json: {e}"))?
    } else {
        vec![]
    };
    let instrumental_config = local.join("instrumentales.json");
    let mut instrumental_dir: Option<PathBuf> = if instrumental_config.exists() {
        serde_json::from_slice(&fs::read(&instrumental_config).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?
    } else {
        None
    };
    if op == "instrumentals" {
        let selected = dir.as_ref().ok_or("Falta la carpeta de instrumentales")?;
        if !selected.is_absolute() {
            return Err("Selecciona una ruta absoluta".into());
        }
        fs::read_dir(selected).map_err(|e| e.to_string())?;
        instrumental_dir = Some(selected.clone());
        fs::create_dir_all(&local).map_err(|e| e.to_string())?;
        let tmp = instrumental_config.with_extension("json.new");
        fs::write(
            &tmp,
            serde_json::to_vec(&instrumental_dir).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?;
        fs::rename(tmp, &instrumental_config).map_err(|e| e.to_string())?;
    }
    if op != "scan" && op != "instrumentals" {
        let path = dir.ok_or("Falta la ruta")?;
        if op == "add" {
            if !path.is_absolute() || path.to_string_lossy().starts_with(r"\\") {
                return Err("Selecciona una carpeta local con su unidad de disco".into());
            }
            fs::read_dir(&path).map_err(|e| format!("No se puede abrir la carpeta: {e}"))?;
            if !dirs.contains(&path) {
                dirs.push(path);
            }
        } else if op == "remove" {
            dirs.retain(|d| d != &path);
        } else {
            return Err("Operación desconocida".into());
        }
        fs::create_dir_all(&local).map_err(|e| e.to_string())?;
        let tmp = config.with_extension("json.new");
        fs::write(&tmp, serde_json::to_vec(&dirs).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
        fs::rename(tmp, &config).map_err(|e| e.to_string())?;
    }
    let mut index = Index::default();
    if let Some(folder) = &instrumental_dir {
        index.walk(&app, folder, folder, true);
    }
    for name in ["Instrumentales", "Biblioteca"] {
        let folder = base.join(name);
        index.walk(&app, &folder, &folder, name == "Instrumentales");
    }
    if let Ok(text) = fs::read_to_string(base.join("carpetas.txt")) {
        for line in text.lines().map(str::trim) {
            let path = Path::new(line);
            if path.is_absolute() && !line.starts_with(r"\\") {
                index.walk(&app, path, path, false);
            }
        }
    }
    for path in &dirs {
        index.walk(&app, path.parent().unwrap_or(path), path, false);
    }
    Ok(
        json!({"dirs":dirs,"instrumentalDir":instrumental_dir,"tracks":index.tracks,"media":index.media}),
    )
}

#[tauri::command]
pub async fn media_index(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    op: String,
    dir: Option<PathBuf>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    tauri::async_runtime::spawn_blocking(move || scan(app, op, dir))
        .await
        .map_err(|e| e.to_string())?
}
