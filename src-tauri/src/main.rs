#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use tauri::Manager;
mod catalogue;
mod library;
#[tauri::command]
fn project(app: tauri::AppHandle, action: String) -> Result<(), String> {
    let w = app
        .get_webview_window("screen")
        .ok_or("Pantalla no disponible")?;
    match action.as_str() {
        "open" => {
            w.show().map_err(|e| e.to_string())?;
            w.set_focus()
        }
        "hide" => w.hide(),
        "full" => w.set_fullscreen(!w.is_fullscreen().unwrap_or(false)),
        "exit" => w.set_fullscreen(false),
        _ => return Err("Acción inválida".into()),
    }
    .map_err(|e| e.to_string())
}
#[tauri::command]
fn ampliar(window: tauri::WebviewWindow, salir: bool) -> Result<bool, String> {
    let activa = !salir && !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(activa).map_err(|e| e.to_string())?;
    Ok(activa)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                let root = library::root(app.handle()).map_err(std::io::Error::other)?;
                let _wifi = std::process::Command::new(root.join("motor/node.exe"))
                    .current_dir(root.join("motor"))
                    .arg("server.cjs")
                    .creation_flags(0x08000000)
                    .spawn();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            library::hymn_index,
            project,
            ampliar,
            library::landscape,
            library::pick_folder,
            library::media_index,
            catalogue::catalogue,
            catalogue::media_access
        ])
        .on_window_event(|w, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if w.label() == "screen" {
                    api.prevent_close();
                    let _ = w.hide();
                } else {
                    w.app_handle().exit(0);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Error al iniciar Seven7Him");
}
