use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Manager;

static INDEX_LOCK: Mutex<()> = Mutex::new(());

pub fn root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        return Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")));
    }
    let dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    // También se puede probar el EXE de Cargo antes de instalar, sin copiar los MP3.
    if dir.ends_with("src-tauri/target/release") && !dir.join("motor").is_dir() {
        if let Some(project) = dir.ancestors().nth(2) {
            if project.join("tauri.conf.json").is_file() {
                return Ok(project.to_owned());
            }
        }
    }
    Ok(dir)
}

fn mp3_number(name: &str) -> Option<u16> {
    let (stem, ext) = name.rsplit_once('.')?;
    if !ext.eq_ignore_ascii_case("mp3") {
        return None;
    }
    let digits = stem
        .trim_start()
        .split(|c: char| !c.is_ascii_digit())
        .next()?;
    let n = digits.parse().ok()?;
    (1..=613).contains(&n).then_some(n)
}

fn numbered_files(dir: &Path) -> Result<BTreeMap<u16, PathBuf>, String> {
    let mut files = BTreeMap::new();
    if !dir.exists() {
        return Ok(files);
    }
    for entry in fs::read_dir(dir).map_err(|e| format!("{}: {e}", dir.display()))? {
        let entry = entry.map_err(|e| e.to_string())?;
        if !entry.file_type().map_err(|e| e.to_string())?.is_file() {
            continue;
        }
        if let Some(n) = mp3_number(&entry.file_name().to_string_lossy()) {
            let path = entry.path();
            if let Some(prev) = files.insert(n, path.clone()) {
                return Err(format!(
                    "Himno {n:03} duplicado: {} y {}",
                    prev.display(),
                    path.display()
                ));
            }
        }
    }
    Ok(files)
}

// Evitar respuestas HTTP de varios megabytes en WebView2. El canal entrega
// fragmentos ordenados por la ruta directa de Tauri, incluso al iniciar.
// Solo el mensaje final vacío autoriza a reemplazar el índice de la UI.
pub fn send_index(channel: tauri::ipc::Channel<String>, data: Value) -> Result<(), String> {
    if !data.is_null() {
        let json = serde_json::to_string(&data).map_err(|e| e.to_string())?;
        let mut rest = json.as_str();
        while !rest.is_empty() {
            // Incluso si hay que escapar cada byte, el mensaje cabe en 8 KiB.
            let mut end = rest.len().min(4000);
            while !rest.is_char_boundary(end) {
                end -= 1;
            }
            channel
                .send(rest[..end].to_owned())
                .map_err(|e| e.to_string())?;
            rest = &rest[end..];
        }
    }
    channel.send(String::new()).map_err(|e| e.to_string())
}

// El acceso a los himnos no depende del motor Wi-Fi ni del tiempo de escaneo
// de las carpetas externas de la biblioteca.
#[tauri::command]
pub async fn hymn_index(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    output: tauri::ipc::Channel<String>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    let base = root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let vocals = numbered_files(&base.join("audio"))?;
        let tracks = numbered_files(&base.join("Instrumentales"))?;
        let scope = app.asset_protocol_scope();
        for path in vocals.values().chain(tracks.values()) {
            scope.allow_file(path).map_err(|e| e.to_string())?;
        }
        send_index(output, json!({ "vocals": vocals, "tracks": tracks }))
    })
    .await
    .map_err(|e| e.to_string())?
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
pub async fn landscape(app: tauri::AppHandle, id: String) -> Result<PathBuf, String> {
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
    app.asset_protocol_scope()
        .allow_file(&file)
        .map_err(|e| e.to_string())?;
    Ok(file)
}

fn external_tracks(app: &tauri::AppHandle, dir: &Path, tracks: &mut BTreeMap<u16, PathBuf>) {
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
            external_tracks(app, &path, tracks);
            continue;
        }
        if !kind.is_file()
            || !matches!(
                path.extension()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_lowercase()
                    .as_str(),
                "mp3" | "ogg" | "wav" | "m4a" | "flac" | "opus" | "aac"
            )
        {
            continue;
        }
        if let Some(n) = hymn_number(&entry.file_name().to_string_lossy()) {
            if app.asset_protocol_scope().allow_file(&path).is_ok() {
                tracks.entry(n).or_insert(path);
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
    let local = crate::catalogue::home(&app).map_err(|e| e.to_string())?;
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
    let mut tracks = BTreeMap::new();
    if let Some(folder) = &instrumental_dir {
        external_tracks(&app, folder, &mut tracks);
    }
    Ok(json!({"tracks":tracks, "instrumentalDir":instrumental_dir}))
}

#[tauri::command]
pub async fn media_index(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    op: String,
    dir: Option<PathBuf>,
    output: tauri::ipc::Channel<String>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Acceso restringido".into());
    }
    tauri::async_runtime::spawn_blocking(move || send_index(output, scan(app, op, dir)?))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn match_only_the_leading_number() {
        for (name, id) in [
            ("002 - Da gloria al Senor.mp3", 2),
            ("088 Oh, aldehuela de Belén.mp3", 88),
            ("098RostroDivino.mp3", 98),
            ("  123 ¡Cuánto nos ama Jesús! #2, 100%.MP3", 123),
            ("0613.mp3", 613),
            ("1.mp3", 1),
        ] {
            assert_eq!(mp3_number(name), Some(id));
        }
        for name in ["000.mp3", "614.mp3", "1234.mp3", "Himno 2.mp3", "002.mp4"] {
            assert_eq!(mp3_number(name), None);
        }
        assert_eq!(hymn_number("Himno 0123.mp3"), Some(123));
    }

    #[test]
    fn bundled_collections_are_complete() {
        for dir in ["audio", "Instrumentales"] {
            let files = numbered_files(&Path::new(env!("CARGO_MANIFEST_DIR")).join(dir)).unwrap();
            assert!(files.keys().copied().eq(1..=613), "Revisa {dir}");
            for file in files.values() {
                assert!(file.metadata().unwrap().len() > 0, "{}", file.display());
            }
        }
    }
}
