use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const STATE_FILE_NAME: &str = "kino_state.json";

fn resolve_state_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data directory: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create app data directory: {e}"))?;
    Ok(dir.join(STATE_FILE_NAME))
}

pub fn load_state(app: &AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = resolve_state_path(app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed reading state file: {e}"))?;
    let parsed = serde_json::from_str(&raw).map_err(|e| format!("Corrupt state JSON: {e}"))?;
    Ok(Some(parsed))
}

pub fn save_state(app: &AppHandle, state: &serde_json::Value) -> Result<(), String> {
    let path = resolve_state_path(app)?;
    let tmp_path = path.with_extension("json.tmp");
    let serialized =
        serde_json::to_string_pretty(state).map_err(|e| format!("Failed serializing state: {e}"))?;

    fs::write(&tmp_path, serialized).map_err(|e| format!("Failed writing temp state: {e}"))?;
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    fs::rename(&tmp_path, &path).map_err(|e| format!("Failed committing state file: {e}"))?;
    Ok(())
}
