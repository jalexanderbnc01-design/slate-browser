export interface BookmarkFolder {
  id: string;
  name: string;
  parentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookmarkRecord {
  id: string;
  name: string;
  url: string;
  favicon?: string;
  folderId: string;
  createdAt: string;
  updatedAt: string;
  lastVisitedAt?: string;
}

export interface BookmarkState {
  bookmarks: BookmarkRecord[];
  folders: BookmarkFolder[];
}

export const BOOKMARKS_STORAGE_KEY = 'osiris.browser.bookmarks.v1';
export const ROOT_FOLDER_ID = 'bookmarks-bar';

const DEFAULT_STATE: BookmarkState = {
  folders: [{ id: ROOT_FOLDER_ID, name: 'Bookmarks Bar', createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() }],
  bookmarks: [],
};

export function normalizeBookmarkUrl(rawUrl: string) {
  const value = rawUrl.trim();
  if (!value) throw new Error('A bookmark URL is required.');
  const parsed = new URL(value);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS bookmark URLs are supported.');
  }
  return parsed.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function loadBookmarkState(): BookmarkState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOKMARKS_STORAGE_KEY) || '{}');
    const folders = Array.isArray(parsed.folders) ? parsed.folders.filter((folder: unknown) => isRecord(folder) && typeof folder.id === 'string' && typeof folder.name === 'string') : [];
    const bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks.flatMap((bookmark: unknown) => {
      if (!isRecord(bookmark) || typeof bookmark.id !== 'string' || typeof bookmark.name !== 'string' || typeof bookmark.url !== 'string') return [];
      try {
        return [{
          id: bookmark.id,
          name: bookmark.name.slice(0, 160),
          url: normalizeBookmarkUrl(bookmark.url),
          favicon: typeof bookmark.favicon === 'string' ? bookmark.favicon.slice(0, 400) : undefined,
          folderId: typeof bookmark.folderId === 'string' ? bookmark.folderId : ROOT_FOLDER_ID,
          createdAt: typeof bookmark.createdAt === 'string' ? bookmark.createdAt : new Date().toISOString(),
          updatedAt: typeof bookmark.updatedAt === 'string' ? bookmark.updatedAt : new Date().toISOString(),
          lastVisitedAt: typeof bookmark.lastVisitedAt === 'string' ? bookmark.lastVisitedAt : undefined,
        } satisfies BookmarkRecord];
      } catch {
        return [];
      }
    }) : [];
    const safeFolders = folders.map((folder: any) => ({ id: folder.id, name: folder.name.slice(0, 80), parentId: typeof folder.parentId === 'string' ? folder.parentId : undefined, createdAt: folder.createdAt || new Date().toISOString(), updatedAt: folder.updatedAt || new Date().toISOString() }));
    if (!safeFolders.some((folder) => folder.id === ROOT_FOLDER_ID)) safeFolders.unshift(DEFAULT_STATE.folders[0]);
    return { folders: safeFolders, bookmarks };
  } catch {
    return DEFAULT_STATE;
  }
}

export function persistBookmarkState(state: BookmarkState) {
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The browser remains usable when storage is unavailable or quota is exceeded.
  }
}

export function bookmarkForUrl(state: BookmarkState, url?: string) {
  if (!url) return undefined;
  try {
    const normalized = normalizeBookmarkUrl(url);
    return state.bookmarks.find((bookmark) => bookmark.url === normalized);
  } catch {
    return undefined;
  }
}

export function createBookmarkId() {
  return `bookmark-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createFolderId() {
  return `folder-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
