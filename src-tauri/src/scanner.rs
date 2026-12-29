use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::RwLock;
use std::time::UNIX_EPOCH;

const MAX_SCAN_DEPTH: usize = 8;
const VIDEO_EXTS: &[&str] = &["mp4", "mkv", "webm", "m4v", "mov", "avi", "ogv"];
const SUBTITLE_EXTS: &[&str] = &["srt", "vtt"];
const IGNORED_DIRS: &[&str] = &[
    "$recycle.bin",
    "system volume information",
    "node_modules",
    ".git",
    "target",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedVideoItem {
    pub id: String,
    pub file_path: String,
    pub file_name: String,
    pub folder_path: String,
    pub folder_name: String,
    pub root_folder: String,
    pub file_size: u64,
    pub modified_at: u64,
    pub stream_url: String,
    pub subtitle_paths: Vec<String>,
}

/// Deterministic FNV-1a 64-bit hex digest so video IDs stay identical across restarts.
pub fn stable_video_id(path: &Path) -> String {
    let normalized = path.to_string_lossy().to_lowercase();
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in normalized.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn has_extension(path: &Path, allowed: &[&str]) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| {
            let lower = ext.to_ascii_lowercase();
            allowed.iter().any(|candidate| *candidate == lower)
        })
        .unwrap_or(false)
}

fn should_skip_dir(name: &str) -> bool {
    if name.starts_with('.') {
        return true;
    }
    let lower = name.to_ascii_lowercase();
    IGNORED_DIRS.iter().any(|ignored| *ignored == lower)
}

fn walk_folder(
    dir: &Path,
    root_folder: &str,
    depth: usize,
    base_url: &str,
    out: &mut Vec<ScannedVideoItem>,
    seen_ids: &mut HashSet<String>,
    media_entries: &mut HashMap<String, PathBuf>,
    subtitle_entries: &mut HashSet<String>,
) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }

    let Ok(read_dir) = fs::read_dir(dir) else {
        return;
    };

    let mut subdirs: Vec<PathBuf> = Vec::new();
    let mut video_files: Vec<PathBuf> = Vec::new();
    let mut subtitle_files: Vec<String> = Vec::new();

    for entry in read_dir.flatten() {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };

        if file_type.is_symlink() {
            continue;
        }

        if file_type.is_dir() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if !should_skip_dir(name) {
                    subdirs.push(path);
                }
            }
        } else if file_type.is_file() {
            if has_extension(&path, VIDEO_EXTS) {
                video_files.push(path);
            } else if has_extension(&path, SUBTITLE_EXTS) {
                let sub_str = path.to_string_lossy().to_string();
                subtitle_entries.insert(sub_str.clone());
                subtitle_files.push(sub_str);
            }
        }
    }

    let folder_path = dir.to_string_lossy().to_string();
    let folder_name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Library")
        .to_string();

    for vpath in video_files {
        let id = stable_video_id(&vpath);
        if !seen_ids.insert(id.clone()) {
            continue;
        }

        let Ok(meta) = fs::metadata(&vpath) else {
            continue;
        };
        let file_size = meta.len();
        let modified_at = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let file_name = vpath
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("video")
            .to_string();

        media_entries.insert(id.clone(), vpath.clone());

        out.push(ScannedVideoItem {
            stream_url: format!("{base_url}/media/{id}"),
            id,
            file_path: vpath.to_string_lossy().to_string(),
            file_name,
            folder_path: folder_path.clone(),
            folder_name: folder_name.clone(),
            root_folder: root_folder.to_string(),
            file_size,
            modified_at,
            subtitle_paths: subtitle_files.clone(),
        });
    }

    for subdir in subdirs {
        walk_folder(
            &subdir,
            root_folder,
            depth + 1,
            base_url,
            out,
            seen_ids,
            media_entries,
            subtitle_entries,
        );
    }
}

pub fn scan_folders(
    folders: &[String],
    base_url: &str,
    media_registry: &RwLock<HashMap<String, PathBuf>>,
    subtitle_registry: &RwLock<HashSet<String>>,
) -> Vec<ScannedVideoItem> {
    let mut results: Vec<ScannedVideoItem> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();
    let mut media_entries: HashMap<String, PathBuf> = HashMap::new();
    let mut subtitle_entries: HashSet<String> = HashSet::new();

    for folder in folders {
        let path = PathBuf::from(folder);
        if !path.is_dir() {
            continue;
        }
        walk_folder(
            &path,
            folder,
            0,
            base_url,
            &mut results,
            &mut seen_ids,
            &mut media_entries,
            &mut subtitle_entries,
        );
    }

    if let Ok(mut guard) = media_registry.write() {
        *guard = media_entries;
    }
    if let Ok(mut guard) = subtitle_registry.write() {
        *guard = subtitle_entries;
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_stable_case_insensitive_video_ids() {
        let a = stable_video_id(Path::new(r"D:\Anime\Frieren\Ep 01.mp4"));
        let b = stable_video_id(Path::new(r"d:\anime\frieren\ep 01.MP4"));
        assert_eq!(a, b);
        assert_eq!(a.len(), 16);
    }
}
