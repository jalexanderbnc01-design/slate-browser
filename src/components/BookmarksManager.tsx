import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  Folder,
  FolderPlus,
  MoreHorizontal,
  Search,
  Trash2,
  Upload,
  X,
  Globe,
} from 'lucide-react';
import type { BookmarkFolder, BookmarkRecord, BookmarkState } from '../services/bookmarks';
import {
  createBookmarkId,
  createFolderId,
  normalizeBookmarkUrl,
  ROOT_FOLDER_ID,
} from '../services/bookmarks';

interface BookmarksManagerProps {
  state: BookmarkState;
  currentUrl?: string;
  currentTitle?: string;
  currentFavicon?: string;
  onSave: (bookmark: BookmarkRecord) => void;
  onDelete: (id: string) => void;
  onCreateFolder: (folder: BookmarkFolder) => void;
  onOpen: (bookmark: BookmarkRecord, newTab: boolean) => void;
  onClose: () => void;
}

const inputClass =
  'w-full h-9 rounded-[8px] border border-white/[0.09] bg-[#292B2F] px-3 text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] outline-none focus:border-[#FF8A24] focus:shadow-[0_0_0_2px_rgba(255,138,36,0.12)] transition-all';

export const BookmarksManager: React.FC<BookmarksManagerProps> = ({
  state,
  currentUrl,
  currentTitle,
  currentFavicon,
  onSave,
  onDelete,
  onCreateFolder,
  onOpen,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState(ROOT_FOLDER_ID);
  const [selectedId, setSelectedId] = useState<string>();
  const [editing, setEditing] = useState<BookmarkRecord | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const visibleBookmarks = useMemo(
    () =>
      state.bookmarks
        .filter((bookmark) => {
          const matchesFolder =
            selectedFolder === 'all' || bookmark.folderId === selectedFolder;
          const haystack = `${bookmark.name} ${bookmark.url}`.toLowerCase();
          return matchesFolder && haystack.includes(query.toLowerCase());
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [query, selectedFolder, state.bookmarks]
  );

  const beginNewBookmark = () => {
    setErrorMessage(null);
    const defaultUrl =
      currentUrl && currentUrl !== 'about:blank'
        ? currentUrl
        : 'https://www.google.com';
    try {
      setEditing({
        id: createBookmarkId(),
        name:
          currentUrl && currentUrl !== 'about:blank'
            ? currentTitle || new URL(defaultUrl).hostname
            : 'Google',
        url: normalizeBookmarkUrl(defaultUrl),
        favicon: currentFavicon,
        folderId: selectedFolder === 'all' ? ROOT_FOLDER_ID : selectedFolder,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setShowEditor(true);
    } catch {
      setEditing({
        id: createBookmarkId(),
        name: '',
        url: 'https://',
        folderId: selectedFolder === 'all' ? ROOT_FOLDER_ID : selectedFolder,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setShowEditor(true);
    }
  };

  const submitEditor = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    try {
      onSave({
        ...editing,
        name: editing.name.trim() || editing.url,
        url: normalizeBookmarkUrl(editing.url),
        updatedAt: new Date().toISOString(),
      });
      setErrorMessage(null);
      setShowEditor(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Bookmark URL is invalid.'
      );
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'slate-bookmarks.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportHtml = () => {
    const items = state.bookmarks
      .map(
        (bookmark) =>
          `<DT><A HREF="${bookmark.url
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')}" ADD_DATE="${Math.floor(
            new Date(bookmark.createdAt).getTime() / 1000
          )}">${bookmark.name.replace(/[<&]/g, '')}</A>`
      )
      .join('\n');
    const blob = new Blob(
      [
        `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<TITLE>Slate Browser Bookmarks</TITLE>\n<DL><p>\n${items}\n</DL>`,
      ],
      { type: 'text/html' }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'slate-bookmarks.html';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[4px] flex items-center justify-center p-4">
      <div className="relative w-full max-w-4xl h-[75vh] flex overflow-hidden rounded-[14px] border border-white/[0.09] bg-[#222427]/95 backdrop-blur-[18px] text-[#ECEDEF] shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
        {/* Sidebar Folders */}
        <aside className="w-56 shrink-0 border-r border-white/[0.09] bg-[#17191C] p-3 flex flex-col justify-between">
          <div>
            <div className="mb-3 px-2 flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[#ECEDEF]">
                Bookmarks
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFolder('all')}
              className={`mb-1 flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                selectedFolder === 'all'
                  ? 'bg-[#303236] text-[#FF8A24]'
                  : 'text-[#96999F] hover:bg-[#35383C] hover:text-[#ECEDEF]'
              }`}
            >
              <Bookmark className="h-4 w-4" />
              <span>All bookmarks</span>
            </button>
            {state.folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => setSelectedFolder(folder.id)}
                className={`mb-1 flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                  selectedFolder === folder.id
                    ? 'bg-[#303236] text-[#FF8A24]'
                    : 'text-[#96999F] hover:bg-[#35383C] hover:text-[#ECEDEF]'
                }`}
              >
                <Folder className="h-4 w-4" />
                <span className="truncate">{folder.name}</span>
              </button>
            ))}
          </div>

          <div className="border-t border-white/[0.09] pt-3 space-y-2">
            <input
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="New folder name"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => {
                if (folderName.trim()) {
                  const now = new Date().toISOString();
                  onCreateFolder({
                    id: createFolderId(),
                    name: folderName.trim(),
                    parentId: ROOT_FOLDER_ID,
                    createdAt: now,
                    updatedAt: now,
                  });
                  setFolderName('');
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-white/[0.09] bg-[#222427] hover:bg-[#35383C] px-2.5 py-1.5 text-[12.5px] text-[#ECEDEF]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New folder</span>
            </button>
          </div>
        </aside>

        {/* Main Bookmark List */}
        <section className="min-w-0 flex-1 p-4 flex flex-col">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 h-9 rounded-[8px] border border-white/[0.09] bg-[#292B2F] focus-within:border-[#FF8A24] px-3 transition-colors">
              <Search className="h-4 w-4 text-[#96999F]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search bookmarks..."
                className="w-full bg-transparent text-[13px] text-[#ECEDEF] placeholder:text-[#96999F] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={beginNewBookmark}
              className="h-9 rounded-[8px] bg-[#FF8A24] px-3.5 text-[13px] font-medium text-[#111214] hover:opacity-90 shrink-0"
            >
              Add bookmark
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bookmarks"
              className="p-2 rounded-[7px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {errorMessage && (
            <div className="mb-3 rounded-[8px] border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12.5px] text-rose-300">
              {errorMessage}
            </div>
          )}

          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto slate-scrollbar">
            {visibleBookmarks.length ? (
              visibleBookmarks.map((bookmark) => (
                <div
                  key={bookmark.id}
                  onClick={() => setSelectedId(bookmark.id)}
                  className={`group flex cursor-pointer items-center gap-3 rounded-[9px] border px-3 py-2 transition-colors ${
                    selectedId === bookmark.id
                      ? 'border-[#FF8A24]/60 bg-[#303236]'
                      : 'border-white/[0.09] bg-[#17191C] hover:bg-[#35383C]/60'
                  }`}
                >
                  <Globe className="h-4 w-4 text-[#96999F] shrink-0" />
                  <button
                    type="button"
                    onClick={() => onOpen(bookmark, false)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[13px] font-medium text-[#ECEDEF]">
                      {bookmark.name}
                    </div>
                    <div className="truncate text-[12px] text-[#96999F]">
                      {bookmark.url}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setErrorMessage(null);
                      setEditing(bookmark);
                      setShowEditor(true);
                    }}
                    title="Edit bookmark"
                    className="p-1 rounded-[6px] text-[#96999F] hover:text-[#ECEDEF] hover:bg-[#35383C]"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(bookmark.id);
                    }}
                    title="Delete bookmark"
                    className="p-1 rounded-[6px] text-[#96999F] hover:text-rose-400 hover:bg-[#35383C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-[9px] border border-dashed border-white/[0.12] p-8 text-center text-[13px] text-[#96999F]">
                No bookmarks match this view.
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-white/[0.09] pt-3 text-[12.5px] text-[#96999F]">
            <button
              type="button"
              onClick={exportJson}
              className="flex items-center gap-1.5 hover:text-[#ECEDEF]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={exportHtml}
              className="flex items-center gap-1.5 hover:text-[#ECEDEF]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export HTML</span>
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 hover:text-[#ECEDEF]">
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void file.text().then((text) => {
                    try {
                      const imported = JSON.parse(text) as BookmarkState;
                      imported.bookmarks?.forEach((bookmark) =>
                        onSave({ ...bookmark, id: createBookmarkId() })
                      );
                      setErrorMessage(null);
                    } catch {
                      setErrorMessage('The selected bookmark file is not valid JSON.');
                    }
                  });
                }}
              />
            </label>
          </div>
        </section>

        {/* Bookmark Details */}
        <aside className="hidden w-60 shrink-0 border-l border-white/[0.09] bg-[#17191C] p-4 lg:block">
          {selectedId ? (
            (() => {
              const bookmark = state.bookmarks.find((item) => item.id === selectedId);
              return bookmark ? (
                <div className="space-y-3">
                  <div className="text-[12px] font-medium text-[#96999F]">
                    Details
                  </div>
                  <div className="text-[14px] font-semibold text-[#ECEDEF]">
                    {bookmark.name}
                  </div>
                  <div className="break-all text-[12px] text-[#96999F]">
                    {bookmark.url}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpen(bookmark, true)}
                    className="w-full h-8 rounded-[7px] bg-[#222427] border border-white/[0.09] hover:bg-[#35383C] text-[12.5px] text-[#ECEDEF]"
                  >
                    Open in new tab
                  </button>
                </div>
              ) : null;
            })()
          ) : (
            <div className="text-[12.5px] text-[#96999F]">
              Select a bookmark to view details.
            </div>
          )}
        </aside>

        {/* Edit / Add Modal */}
        {showEditor && editing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-[4px] p-4">
            <form
              onSubmit={submitEditor}
              className="w-full max-w-md rounded-[12px] border border-white/[0.09] bg-[#222427]/95 backdrop-blur-[18px] p-5 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-[14px] font-semibold text-[#ECEDEF]">
                  Edit bookmark
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="p-1 text-[#96999F] hover:text-[#ECEDEF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <label className="block text-[12px] text-[#96999F]">
                Name
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="block text-[12px] text-[#96999F]">
                URL
                <input
                  value={editing.url}
                  onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="block text-[12px] text-[#96999F]">
                Folder
                <select
                  value={editing.folderId}
                  onChange={(e) =>
                    setEditing({ ...editing, folderId: e.target.value })
                  }
                  className={`${inputClass} mt-1`}
                >
                  {state.folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="px-3.5 py-1.5 rounded-[7px] text-[13px] text-[#96999F] hover:bg-[#35383C] hover:text-[#ECEDEF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-[7px] bg-[#FF8A24] text-[13px] font-medium text-[#111214] hover:opacity-90"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
