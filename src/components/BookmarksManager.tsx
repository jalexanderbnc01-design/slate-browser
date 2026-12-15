import React, { useMemo, useState } from 'react';
import { Bookmark, Download, Folder, FolderPlus, MoreHorizontal, Search, Trash2, Upload, X } from 'lucide-react';
import type { BookmarkFolder, BookmarkRecord, BookmarkState } from '../services/bookmarks';
import { createBookmarkId, createFolderId, normalizeBookmarkUrl, ROOT_FOLDER_ID } from '../services/bookmarks';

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

const inputClass = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500';

export const BookmarksManager: React.FC<BookmarksManagerProps> = ({ state, currentUrl, currentTitle, currentFavicon, onSave, onDelete, onCreateFolder, onOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState(ROOT_FOLDER_ID);
  const [selectedId, setSelectedId] = useState<string>();
  const [editing, setEditing] = useState<BookmarkRecord | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [folderName, setFolderName] = useState('');

  const visibleBookmarks = useMemo(() => state.bookmarks.filter((bookmark) => {
    const matchesFolder = selectedFolder === 'all' || bookmark.folderId === selectedFolder;
    const haystack = `${bookmark.name} ${bookmark.url}`.toLowerCase();
    return matchesFolder && haystack.includes(query.toLowerCase());
  }).sort((a, b) => a.name.localeCompare(b.name)), [query, selectedFolder, state.bookmarks]);

  const beginNewBookmark = () => {
    if (!currentUrl) return;
    try {
      setEditing({ id: createBookmarkId(), name: currentTitle || new URL(currentUrl).hostname, url: normalizeBookmarkUrl(currentUrl), favicon: currentFavicon, folderId: selectedFolder === 'all' ? ROOT_FOLDER_ID : selectedFolder, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      setShowEditor(true);
    } catch {
      // The current page can be an unsupported browser URL.
    }
  };

  const submitEditor = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    try {
      onSave({ ...editing, name: editing.name.trim() || editing.url, url: normalizeBookmarkUrl(editing.url), updatedAt: new Date().toISOString() });
      setShowEditor(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Bookmark URL is invalid.');
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'osiris-bookmarks.json'; link.click(); URL.revokeObjectURL(url);
  };

  const exportHtml = () => {
    const items = state.bookmarks.map((bookmark) => `<DT><A HREF="${bookmark.url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" ADD_DATE="${Math.floor(new Date(bookmark.createdAt).getTime() / 1000)}">${bookmark.name.replace(/[<&]/g, '')}</A>`).join('\n');
    const blob = new Blob([`<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<TITLE>Slate Browser Bookmarks</TITLE>\n<DL><p>\n${items}\n</DL>`], { type: 'text/html' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'osiris-bookmarks.html'; link.click(); URL.revokeObjectURL(url);
  };

  return <div className="absolute inset-2 z-40 flex overflow-hidden rounded-xl border border-cyan-500/40 bg-slate-950/95 shadow-2xl backdrop-blur-md">
    <aside className="w-48 shrink-0 border-r border-slate-800 p-3">
      <div className="mb-3 flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">Bookmarks</span><button onClick={onClose} className="text-slate-500 hover:text-white"><X className="h-4 w-4" /></button></div>
      <button onClick={() => setSelectedFolder('all')} className={`mb-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${selectedFolder === 'all' ? 'bg-cyan-950 text-cyan-200' : 'text-slate-400 hover:bg-slate-900'}`}><Bookmark className="h-3.5 w-3.5" />All bookmarks</button>
      {state.folders.map((folder) => <button key={folder.id} onClick={() => setSelectedFolder(folder.id)} className={`mb-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${selectedFolder === folder.id ? 'bg-cyan-950 text-cyan-200' : 'text-slate-400 hover:bg-slate-900'}`}><Folder className="h-3.5 w-3.5" />{folder.name}</button>)}
      <div className="mt-4 border-t border-slate-800 pt-3"><input value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="New folder" className={inputClass} /><button onClick={() => { if (folderName.trim()) { const now = new Date().toISOString(); onCreateFolder({ id: createFolderId(), name: folderName.trim(), parentId: ROOT_FOLDER_ID, createdAt: now, updatedAt: now }); setFolderName(''); } }} className="mt-1 flex w-full items-center justify-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[11px] text-slate-300 hover:border-cyan-500"><FolderPlus className="h-3.5 w-3.5" />New folder</button></div>
    </aside>
    <section className="min-w-0 flex-1 p-3">
      <div className="mb-3 flex items-center gap-2"><div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2"><Search className="h-3.5 w-3.5 text-slate-500" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search bookmarks..." className="w-full bg-transparent text-xs text-slate-200 outline-none" /></div><button onClick={beginNewBookmark} className="rounded-lg bg-cyan-500 px-2.5 py-2 text-[11px] font-bold text-slate-950 hover:bg-cyan-400">+ New Bookmark</button></div>
      <div className="max-h-[calc(100%-70px)] space-y-1 overflow-y-auto">{visibleBookmarks.length ? visibleBookmarks.map((bookmark) => <div key={bookmark.id} onClick={() => setSelectedId(bookmark.id)} className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 ${selectedId === bookmark.id ? 'border-cyan-500/60 bg-cyan-950/40' : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'}`}><span className="text-sm">{bookmark.favicon || '🌐'}</span><button onClick={() => onOpen(bookmark, false)} className="min-w-0 flex-1 text-left"><div className="truncate text-xs font-semibold text-slate-100">{bookmark.name}</div><div className="truncate font-mono text-[10px] text-slate-500">{bookmark.url}</div></button><button onClick={() => { setEditing(bookmark); setShowEditor(true); }} title="Edit bookmark" className="hidden text-slate-500 hover:text-cyan-300 group-hover:block"><MoreHorizontal className="h-4 w-4" /></button><button onClick={() => onDelete(bookmark.id)} title="Delete bookmark" className="hidden text-slate-500 hover:text-rose-300 group-hover:block"><Trash2 className="h-4 w-4" /></button></div>) : <div className="rounded-lg border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">No bookmarks match this view.</div>}</div>
      <div className="mt-3 flex gap-2 border-t border-slate-800 pt-2"><button onClick={exportJson} className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-300"><Download className="h-3 w-3" />Export JSON</button><button onClick={exportHtml} className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-300"><Download className="h-3 w-3" />Export HTML</button><label className="flex cursor-pointer items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-300"><Upload className="h-3 w-3" />Import JSON<input type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; void file.text().then((text) => { try { const imported = JSON.parse(text) as BookmarkState; imported.bookmarks?.forEach((bookmark) => onSave({ ...bookmark, id: createBookmarkId() })); } catch { window.alert('This bookmark file is not valid JSON.'); } }); }} /></label></div>
    </section>
    <aside className="hidden w-56 shrink-0 border-l border-slate-800 p-3 lg:block">{selectedId ? (() => { const bookmark = state.bookmarks.find((item) => item.id === selectedId); return bookmark ? <><div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Selected bookmark</div><div className="text-sm font-semibold text-slate-100">{bookmark.name}</div><div className="mt-2 break-all font-mono text-[10px] text-cyan-300">{bookmark.url}</div><button onClick={() => onOpen(bookmark, true)} className="mt-4 w-full rounded-lg border border-cyan-500/50 px-2 py-2 text-xs text-cyan-200 hover:bg-cyan-950">Open in new tab</button></> : null; })() : <div className="text-xs text-slate-600">Select a bookmark to view details.</div>}</aside>
    {showEditor && editing && <div className="absolute inset-0 flex items-start justify-center bg-slate-950/70 p-8"><form onSubmit={submitEditor} className="w-full max-w-md rounded-xl border border-cyan-500/40 bg-slate-900 p-4 shadow-2xl"><div className="mb-3 flex items-center justify-between"><div className="text-xs font-bold uppercase tracking-wider text-cyan-300">Bookmark this page</div><button type="button" onClick={() => setShowEditor(false)}><X className="h-4 w-4 text-slate-500" /></button></div><label className="mb-2 block text-[10px] uppercase text-slate-500">Name<input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClass} /></label><label className="mb-2 block text-[10px] uppercase text-slate-500">URL<input value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} className={inputClass} /></label><label className="mb-4 block text-[10px] uppercase text-slate-500">Folder<select value={editing.folderId} onChange={(e) => setEditing({ ...editing, folderId: e.target.value })} className={inputClass}>{state.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setShowEditor(false)} className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-400">Cancel</button><button type="submit" className="rounded bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950">Save</button></div></form></div>}
  </div>;
};
