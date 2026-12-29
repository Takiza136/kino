mod scanner;
mod server;
mod store;

use scanner::{scan_folders, ScannedVideoItem};
use serde::Serialize;
use server::{start_media_server, MediaRegistry};
use std::collections::HashSet;
use std::fs;
use std::sync::{Arc, RwLock};
use tauri::{AppHandle, State};

struct AppBackendState {
    port: u16,
    base_url: String,
    media_registry: MediaRegistry,
    subtitle_registry: Arc<RwLock<HashSet<String>>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ServerInfoResponse {
    base_url: String,
    port: u16,
}

#[tauri::command]
fn get_server_info(state: State<'_, AppBackendState>) -> ServerInfoResponse {
    ServerInfoResponse {
        base_url: state.base_url.clone(),
        port: state.port,
    }
}

#[tauri::command]
fn scan_library_folders(
    folders: Vec<String>,
    state: State<'_, AppBackendState>,
) -> Vec<ScannedVideoItem> {
    scan_folders(
        &folders,
        &state.base_url,
        &state.media_registry,
        &state.subtitle_registry,
    )
}

#[tauri::command]
fn read_subtitle_file(path: String, state: State<'_, AppBackendState>) -> Result<String, String> {
    let allowed = state
        .subtitle_registry
        .read()
        .map_err(|_| "Subtitle lock failed".to_string())?
        .contains(&path);
    if !allowed {
        return Err("Subtitle file is not in a scanned library folder".to_string());
    }
    let bytes = fs::read(&path).map_err(|e| format!("Could not read subtitle: {e}"))?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[tauri::command]
fn load_app_state(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    store::load_state(&app)
}

#[tauri::command]
fn save_app_state(app: AppHandle, state: serde_json::Value) -> Result<(), String> {
    store::save_state(&app, &state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let server_handle = start_media_server().expect("Failed to start local Kino media server");

    let backend_state = AppBackendState {
        port: server_handle.port,
        base_url: server_handle.base_url,
        media_registry: server_handle.registry,
        subtitle_registry: Arc::new(RwLock::new(HashSet::new())),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(backend_state)
        .invoke_handler(tauri::generate_handler![
            get_server_info,
            scan_library_folders,
            read_subtitle_file,
            load_app_state,
            save_app_state
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kino application");
}
