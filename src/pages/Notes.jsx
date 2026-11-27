import { useContext, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Folder,
  FolderPlus,
  Highlighter,
  Loader2,
  Pencil,
  Plus,
  Quote,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AppContext } from '../context.jsx';
import { navigate } from '../utils.js';
import { translate } from '../i18n.js';
import './NotesPage.css';

const request = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.message || `HTTP ${response.status}`);
  }
  return data;
};

function sortNotes(notes) {
  return [...notes].sort((a, b) => {
    const ai = Number.isFinite(a.sortIndex) ? a.sortIndex : null;
    const bi = Number.isFinite(b.sortIndex) ? b.sortIndex : null;
    if (ai !== null || bi !== null) return (ai ?? 1e9) - (bi ?? 1e9);
    if (a.chapterIndex !== b.chapterIndex) {
      return (a.chapterIndex ?? 9999) - (b.chapterIndex ?? 9999);
    }
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });
}

export default function Notes({ bookId = '' }) {
  const { books, prefs } = useContext(AppContext);
  const language = prefs?.language || 'zh';
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [editDraft, setEditDraft] = useState({ quote: '', content: '', folderId: '' });
  const [saving, setSaving] = useState(false);
  const [batchFolder, setBatchFolder] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [bookMenu, setBookMenu] = useState(false);

  const book = books.find((item) => item.id === bookId) || null;
  const currentBook = book || null;

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = bookId
        ? await request(`/api/books/${bookId}/notes`)
        : await request('/api/notes');
      setNotes(sortNotes(data?.notes || []));
      setFolders(Array.isArray(data?.folders) ? data.folders : []);
      setSelected([]);
    } catch (err) {
      setError(err.message || '笔记加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const bookGroups = useMemo(() => {
    const map = new Map();
    for (const note of notes) {
      if (!map.has(note.bookId)) {
        map.set(note.bookId, {
          bookId: note.bookId,
          bookTitle: note.bookTitle || '未命名书籍',
          count: 0,
          latest: note.updatedAt || note.createdAt,
        });
      }
      const entry = map.get(note.bookId);
      entry.count += 1;
      if (new Date(note.updatedAt || 0) > new Date(entry.latest || 0)) entry.latest = note.updatedAt;
    }
    return [...map.values()].sort((a, b) => {
      const ai = books.findIndex((item) => item.id === a.bookId);
      const bi = books.findIndex((item) => item.id === b.bookId);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
  }, [notes, books]);

  const folderMap = useMemo(() => new Map(folders.map((folder) => [folder.id, folder])), [folders]);
  const foldered = useMemo(() => {
    const groups = [{ id: '', name: '未分组', notes: [] }];
    for (const folder of folders) groups.push({ id: folder.id, name: folder.name, notes: [] });
    const byId = new Map(groups.map((group) => [group.id, group]));
    for (const note of notes) {
      const group = byId.get(note.folderId || '') || byId.get('');
      group.notes.push(note);
    }
    return groups.filter((group) => group.notes.length || group.id !== '');
  }, [notes, folders]);

  const toggleSelected = (id) => {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const toggleFolder = (id) => {
    setCollapsedFolders((current) => ({ ...current, [id || 'ungrouped']: !current[id || 'ungrouped'] }));
  };

  const viewInOriginal = (note) => {
    const params = new URLSearchParams();
    if (note.chapterIndex !== null && note.chapterIndex !== undefined) {
      params.set('chapter', String(note.chapterIndex));
    }
    if (note.page) params.set('page', String(note.page));
    if (note.quote) params.set('q', note.quote);
    params.set('note', note.id);
    navigate(`/reader/${note.bookId}?${params.toString()}`);
  };

  const selectAll = () => {
    setSelected(selected.length === notes.length ? [] : notes.map((note) => note.id));
  };

  const beginEdit = (note) => {
    setEditing(note);
    setEditDraft({
      quote: note.quote || '',
      content: note.content || '',
      folderId: note.folderId || '',
    });
  };

  const saveEdit = async () => {
    if (!editing || saving) return;
    setSaving(true);
    setError('');
    try {
      await request(`/api/notes/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editDraft),
      });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const batchAction = async (action) => {
    if (!selected.length) return;
    if (action === 'delete' && !window.confirm(`删除选中的 ${selected.length} 条笔记？`)) return;
    try {
      await request('/api/notes/batch', {
        method: 'POST',
        body: JSON.stringify({
          ids: selected,
          action,
          folderId: batchFolder || null,
        }),
      });
      setSelected([]);
      await load();
    } catch (err) {
      setError(err.message || '批量操作失败');
    }
  };

  const createFolder = async () => {
    if (!bookId) return;
    const name = window.prompt('新建分组名称');
    if (!name?.trim()) return;
    try {
      await request(`/api/books/${bookId}/note-folders`, {
        method: 'POST',
        body: JSON.stringify({ name: name.trim() }),
      });
      await load();
    } catch (err) {
      setError(err.message || '创建分组失败');
    }
  };

  const revealFolder = async () => {
    if (!bookId) return;
    try {
      await request(`/api/books/${bookId}/notes/reveal`, { method: 'POST' });
    } catch (err) {
      setError(err.message || '打开文件夹失败');
    }
  };

  if (!bookId) {
    return (
      <div className="page notes-page">
        <header className="notes-page-head">
          <div>
            <p className="eyebrow">READING NOTES</p>
            <h1>{translate(language, 'notes.title')}</h1>
            <p className="page-sub">{translate(language, 'notes.subtitle')}</p>
          </div>
        </header>
        {error ? <div className="notes-page-error">{error}</div> : null}
        {loading ? (
          <div className="notes-page-empty"><Loader2 size={20} className="spin" /> 正在加载…</div>
        ) : !bookGroups.length ? (
          <div className="notes-page-empty">
            <Quote size={24} />
            <strong>{translate(language, 'notes.empty')}</strong>
            <p>{translate(language, 'notes.emptyHint')}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/library')}>
              <Plus size={15} /> {translate(language, 'notes.goRead')}
            </button>
          </div>
        ) : (
          <div className="notes-book-grid">
            {bookGroups.map((group) => (
              <button
                key={group.bookId}
                type="button"
                className="notes-book-card"
                onClick={() => navigate(`/notes/${group.bookId}`)}
              >
                <BookOpen size={20} />
                <span>
                  <strong>{group.bookTitle}</strong>
                  <small>{group.count} 条笔记</small>
                </span>
                <ChevronDown size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page notes-page">
      <header className="notes-page-head">
        <div className="notes-detail-title">
          <button type="button" className="text-btn" onClick={() => navigate('/notes')}>
            <ArrowLeft size={14} /> 所有书
          </button>
          <p className="eyebrow">BOOK NOTES</p>
          <h1>{currentBook?.title || notes[0]?.bookTitle || '笔记'}</h1>
          <p className="page-sub">{notes.length} 条笔记 · {folders.length} 个分组</p>
        </div>
        <div className="notes-page-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={createFolder}>
            <FolderPlus size={14} /> 新建分组
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={revealFolder}>
            <Folder size={14} /> 打开存储文件夹
          </button>
          <a className="btn btn-ghost btn-sm" href={`/api/books/${bookId}/notes.docx`}>
            <Download size={14} /> 导出 Word
          </a>
        </div>
      </header>

      {error ? <div className="notes-page-error">{error}</div> : null}
      {loading ? (
        <div className="notes-page-empty"><Loader2 size={20} className="spin" /> 正在加载…</div>
      ) : (
        <>
          <div className="notes-batch-bar">
            <label>
              <input type="checkbox" checked={selected.length === notes.length && notes.length > 0} onChange={selectAll} />
              全选
            </label>
            <span>{selected.length ? `已选 ${selected.length} 条` : '选择笔记后可批量管理'}</span>
            {selected.length ? (
              <>
                <select value={batchFolder} onChange={(event) => setBatchFolder(event.target.value)}>
                  <option value="">未分组</option>
                  {folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}
                </select>
                <button type="button" onClick={() => batchAction('copy')}><Copy size={13} /> 复制到</button>
                <button type="button" onClick={() => batchAction('move')}><Folder size={13} /> 移动到</button>
                <button type="button" className="is-danger" onClick={() => batchAction('delete')}><Trash2 size={13} /> 删除</button>
              </>
            ) : null}
          </div>

          <div className="notes-folder-list">
            {foldered.map((group) => (
              <section className="notes-folder" key={group.id || 'ungrouped'}>
                <button
                  type="button"
                  className="notes-folder-head"
                  onClick={() => toggleFolder(group.id)}
                  aria-expanded={!collapsedFolders[group.id || 'ungrouped']}
                >
                  <span><Folder size={14} /> {group.name}</span>
                  <small>{group.notes.length} 条</small>
                  <ChevronDown
                    size={14}
                    className={!collapsedFolders[group.id || 'ungrouped'] ? 'is-open' : ''}
                  />
                </button>
                {!collapsedFolders[group.id || 'ungrouped'] ? (
                <div className="notes-list">
                  {sortNotes(group.notes).map((note) => (
                    <article className={`note-card ${note.style ? `is-${note.style}` : ''}`} key={note.id} style={note.color ? { '--note-color': note.color } : undefined}>
                      <div className="note-card-top">
                        <input
                          type="checkbox"
                          checked={selected.includes(note.id)}
                          onChange={() => toggleSelected(note.id)}
                          aria-label="选择笔记"
                        />
                        <span>{note.chapterTitle || (note.page ? `第 ${note.page} 页` : '未分章')}</span>
                        <button type="button" className="note-view-btn" onClick={() => viewInOriginal(note)}>
                          <BookOpen size={12} /> 在原文中查看
                        </button>
                        <button type="button" className="note-edit-btn" onClick={() => beginEdit(note)}>
                          <Pencil size={12} /> 编辑
                        </button>
                      </div>
                      {note.quote ? (
                        <blockquote className="note-excerpt">
                          <Highlighter size={13} />
                          <span>{note.quote}</span>
                        </blockquote>
                      ) : null}
                      {note.content ? (
                        <p className="note-thought"><span>想法</span>{note.content}</p>
                      ) : (
                        <p className="note-thought is-muted">还没有写下想法</p>
                      )}
                    </article>
                  ))}
                </div>
                ) : null}
              </section>
            ))}
          </div>
        </>
      )}

      {editing ? (
        <div className="note-edit-modal" role="dialog" aria-modal="true">
          <div className="note-edit-card">
            <header>
              <h2>编辑笔记</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="关闭"><X size={16} /></button>
            </header>
            <label>摘录<textarea value={editDraft.quote} onChange={(event) => setEditDraft((current) => ({ ...current, quote: event.target.value }))} rows={4} /></label>
            <label>想法<textarea value={editDraft.content} onChange={(event) => setEditDraft((current) => ({ ...current, content: event.target.value }))} rows={5} /></label>
            <label>分组
              <select value={editDraft.folderId} onChange={(event) => setEditDraft((current) => ({ ...current, folderId: event.target.value }))}>
                <option value="">未分组</option>
                {folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}
              </select>
            </label>
            <div className="note-edit-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={saveEdit} disabled={saving}>
                {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />} 保存
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>取消</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
