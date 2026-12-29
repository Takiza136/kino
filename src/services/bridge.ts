import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { parseVideoFilename } from '../../lib/parser.mjs';
import type { VideoRecord } from '../../lib/parser.d.mts';

export interface ServerInfo {
  baseUrl: string;
  port: number;
}

export interface RawScannedVideo {
  id: string;
  filePath: string;
  fileName: string;
  folderPath: string;
  folderName: string;
  rootFolder: string;
  fileSize: number;
  modifiedAt: number;
  streamUrl: string;
  subtitlePaths: string[];
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getServerInfo(): Promise<ServerInfo | null> {
  if (!isTauriRuntime()) return null;
  return invoke<ServerInfo>('get_server_info');
}

export async function pickVideoFolders(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    directory: true,
    multiple: true,
    title: 'Select anime or series batch folders',
  });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function scanLibraryFolders(folders: string[]): Promise<VideoRecord[]> {
  if (!isTauriRuntime() || folders.length === 0) return [];
  const rawList = await invoke<RawScannedVideo[]>('scan_library_folders', { folders });
  return rawList.map((item) => {
    const parsed = parseVideoFilename(item.fileName, item.folderName);
    return {
      ...item,
      ...parsed,
    };
  });
}

export async function readSubtitleFile(path: string): Promise<string> {
  if (!isTauriRuntime()) return '';
  return invoke<string>('read_subtitle_file', { path });
}

export async function loadPersistedState<T>(): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  return invoke<T | null>('load_app_state');
}

export async function savePersistedState<T>(state: T): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('save_app_state', { state });
}
