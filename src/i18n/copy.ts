import type { Lang } from '../types/app.ts';

export interface CopyDictionary {
  nav: {
    searchPlaceholder: string;
    clearSearch: string;
    foldersBtn: string;
    rescanBtn: string;
    backToLibrary: string;
  };
  empty: {
    title: string;
    subtitle: string;
    addFolderCta: string;
    browserNote: string;
    features: Array<{ title: string; desc: string }>;
  };
  library: {
    continueWatching: string;
    filterAll: string;
    filterUnwatched: string;
    filterInProgress: string;
    sortLabel: string;
    sortNatural: string;
    sortRecentWatched: string;
    sortNewestFile: string;
    sortLargest: string;
    viewGrid: string;
    viewGrouped: string;
    showingCount: (shown: number, total: number, seriesCount: number) => string;
    noMatches: string;
    resetFilters: string;
    watchedBadge: string;
    timeLeft: (formatted: string) => string;
    episodesCount: (count: number) => string;
    watchedProgress: (watched: number, total: number) => string;
    markWatched: string;
    resetProgress: string;
    mkvFallbackNote: string;
    scanningText: string;
    thumbnailsProgress: (done: number, total: number) => string;
  };
  foldersModal: {
    title: string;
    subtitle: string;
    addFolder: string;
    rescanAll: string;
    clearThumbs: string;
    clearedThumbs: string;
    emptyList: string;
    removeAria: string;
    closeAria: string;
    videosCount: (count: number) => string;
  };
  previewWatch: {
    resumeNotice: (timecode: string) => string;
    nextPrNote: string;
    markWatchedBtn: string;
    resetProgressBtn: string;
  };
}

export const COPY: Record<Lang, CopyDictionary> = {
  en: {
    nav: {
      searchPlaceholder: 'Search episodes, series, or folder... ( / )',
      clearSearch: 'Clear search',
      foldersBtn: 'Folders',
      rescanBtn: 'Rescan',
      backToLibrary: 'Library',
    },
    empty: {
      title: 'Point Kino at your downloaded video folders',
      subtitle:
        'Add one or more anime, series, or movie batch folders. Kino indexes episodes locally with Rust, captures real video thumbnails, and remembers where you left off.',
      addFolderCta: 'Add Video Folder',
      browserNote: 'Run via npm run tauri:dev to access local Windows folders.',
      features: [
        {
          title: 'Real Frame Thumbnails',
          desc: 'Extracts actual frames and durations locally and caches them in IndexedDB for instant startup.',
        },
        {
          title: 'Smart Episode Grouping',
          desc: 'Cleans fansub tags and naturally sorts batch folders so Ep 2 always comes before Ep 10.',
        },
        {
          title: 'YouTube-Style Watch Flow',
          desc: 'Tracks progress per episode, resumes automatically, and prepares Up Next & curated suggestions.',
        },
      ],
    },
    library: {
      continueWatching: 'Continue Watching',
      filterAll: 'All',
      filterUnwatched: 'Unwatched',
      filterInProgress: 'In Progress',
      sortLabel: 'Sort',
      sortNatural: 'Episode order',
      sortRecentWatched: 'Recently watched',
      sortNewestFile: 'Recently added',
      sortLargest: 'Largest file',
      viewGrid: 'Grid',
      viewGrouped: 'By Folder',
      showingCount: (shown, total, seriesCount) =>
        shown === total
          ? `${total.toLocaleString()} videos · ${seriesCount} ${seriesCount === 1 ? 'folder' : 'folders'}`
          : `Showing ${shown.toLocaleString()} of ${total.toLocaleString()} videos`,
      noMatches: 'No videos match your current search or filter.',
      resetFilters: 'Reset filters',
      watchedBadge: 'Watched',
      timeLeft: (formatted) => `${formatted} left`,
      episodesCount: (count) => `${count} ${count === 1 ? 'episode' : 'episodes'}`,
      watchedProgress: (watched, total) => `${watched}/${total} watched`,
      markWatched: 'Mark as watched',
      resetProgress: 'Reset progress',
      mkvFallbackNote: 'MKV preview',
      scanningText: 'Scanning local folders...',
      thumbnailsProgress: (done, total) => `Capturing thumbnails ${done}/${total}`,
    },
    foldersModal: {
      title: 'Library Folders',
      subtitle: 'Manage the local directories Kino scans for .mp4, .mkv, .webm, and subtitles.',
      addFolder: 'Add Folder',
      rescanAll: 'Rescan Library',
      clearThumbs: 'Rebuild Thumbnails',
      clearedThumbs: 'Thumbnail cache cleared',
      emptyList: 'No folders added yet.',
      removeAria: 'Remove folder',
      closeAria: 'Close modal',
      videosCount: (count) => `${count} ${count === 1 ? 'video' : 'videos'}`,
    },
    previewWatch: {
      resumeNotice: (timecode) => `Resumed at ${timecode}`,
      nextPrNote: 'PR #3 replaces these temporary controls with Kino custom player, Skip OP (+85s), and subtitles.',
      markWatchedBtn: 'Mark watched',
      resetProgressBtn: 'Reset progress',
    },
  },
  id: {
    nav: {
      searchPlaceholder: 'Cari episode, judul anime, atau folder... ( / )',
      clearSearch: 'Hapus pencarian',
      foldersBtn: 'Folder',
      rescanBtn: 'Pindai Ulang',
      backToLibrary: 'Pustaka',
    },
    empty: {
      title: 'Arahkan Kino ke folder video hasil unduhanmu',
      subtitle:
        'Tambahkan satu atau beberapa folder batch anime, series, atau film. Kino memindai episode secara lokal dengan Rust, mengambil thumbnail frame asli, dan mengingat menit terakhirmu.',
      addFolderCta: 'Tambah Folder Video',
      browserNote: 'Jalankan lewat npm run tauri:dev untuk mengakses folder lokal Windows.',
      features: [
        {
          title: 'Thumbnail Frame Asli',
          desc: 'Mengambil cuplikan adegan dan durasi asli secara lokal lalu menyimpannya di cache agar instan saat dibuka lagi.',
        },
        {
          title: 'Pengelompokan Episode Pintar',
          desc: 'Membersihkan tag fansub dan mengurutkan episode secara natural agar Ep 2 selalu sebelum Ep 10.',
        },
        {
          title: 'Alur Nonton ala YouTube',
          desc: 'Mencatat progres per episode, lanjut otomatis di menit terakhir, dan siap untuk Up Next serta suggestion pilihanmu.',
        },
      ],
    },
    library: {
      continueWatching: 'Lanjutkan Menonton',
      filterAll: 'Semua',
      filterUnwatched: 'Belum Ditonton',
      filterInProgress: 'Sedang Ditonton',
      sortLabel: 'Urutkan',
      sortNatural: 'Urutan episode',
      sortRecentWatched: 'Terakhir ditonton',
      sortNewestFile: 'Terbaru diunduh',
      sortLargest: 'Ukuran terbesar',
      viewGrid: 'Grid',
      viewGrouped: 'Per Folder',
      showingCount: (shown, total, seriesCount) =>
        shown === total
          ? `${total.toLocaleString()} video · ${seriesCount} folder`
          : `Menampilkan ${shown.toLocaleString()} dari ${total.toLocaleString()} video`,
      noMatches: 'Tidak ada video yang cocok dengan pencarian atau filter aktif.',
      resetFilters: 'Reset filter',
      watchedBadge: 'Selesai',
      timeLeft: (formatted) => `Sisa ${formatted}`,
      episodesCount: (count) => `${count} episode`,
      watchedProgress: (watched, total) => `${watched}/${total} selesai`,
      markWatched: 'Tandai selesai',
      resetProgress: 'Reset progres',
      mkvFallbackNote: 'Pratinjau MKV',
      scanningText: 'Memindai folder lokal...',
      thumbnailsProgress: (done, total) => `Membuat thumbnail ${done}/${total}`,
    },
    foldersModal: {
      title: 'Folder Pustaka',
      subtitle: 'Atur folder lokal yang dipindai Kino untuk file .mp4, .mkv, .webm, dan subtitle.',
      addFolder: 'Tambah Folder',
      rescanAll: 'Pindai Ulang',
      clearThumbs: 'Buat Ulang Thumbnail',
      clearedThumbs: 'Cache thumbnail dibersihkan',
      emptyList: 'Belum ada folder yang ditambahkan.',
      removeAria: 'Hapus folder',
      closeAria: 'Tutup jendela',
      videosCount: (count) => `${count} video`,
    },
    previewWatch: {
      resumeNotice: (timecode) => `Dilanjutkan dari ${timecode}`,
      nextPrNote: 'PR #3 mengganti kontrol sementara ini dengan player kustom Kino, tombol Skip OP (+85s), dan subtitle.',
      markWatchedBtn: 'Tandai selesai',
      resetProgressBtn: 'Reset progres',
    },
  },
};
