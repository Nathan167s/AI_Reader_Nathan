import crypto from 'node:crypto';
import { AIError, callAI, resolveAi } from './ai.js';
import { getNotesData, getSettings } from './store.js';

const FOLDER_NAME_MAX = 80;
const FILENAME_TITLE_MAX = 80;
// 需求：章节数 > 1 且字数 > 10000 的书籍才自动建立章节文件夹。
const CHAPTER_FOLDER_MIN_WORDS = 10000;

function clean(value, max = 2000) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function timeOf(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object || {}, key);
}

export function noteSummary(note, extra = {}) {
  return {
    id: note.id,
    bookId: note.bookId,
    bookTitle: note.bookTitle,
    chapterIndex: note.chapterIndex,
    chapterTitle: note.chapterTitle,
    page: note.page,
    quote: note.quote,
    title: note.title,
    content: note.content,
    style: note.style || '',
    color: note.color || '',
    kind: note.kind || '',
    category: note.category || '未分类',
    tags: note.tags || [],
    aiTitle: note.aiTitle || '',
    aiSummary: note.aiSummary || '',
    folderId: typeof note.folderId === 'string' && note.folderId ? note.folderId : null,
    sortIndex: Number.isInteger(extra.sortIndex) ? extra.sortIndex : null,
    quoteOffset: Number.isInteger(extra.quoteOffset) ? extra.quoteOffset : null,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function createNote(input, book, folderId = null) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    bookId: book.id,
    bookTitle: book.title,
    chapterIndex: Number.isInteger(input.chapterIndex) ? input.chapterIndex : null,
    chapterTitle: clean(input.chapterTitle, 120),
    page: Number.isInteger(input.page) ? input.page : null,
    quote: clean(input.quote, 4000),
    title: clean(input.title, 160),
    content: clean(input.content, 8000),
    style: clean(input.style, 20),
    color: clean(input.color, 20),
    kind: clean(input.kind, 20),
    category: clean(input.category, 40) || '未分类',
    tags: Array.isArray(input.tags) ? input.tags.map((tag) => clean(tag, 20)).slice(0, 8) : [],
    aiTitle: '',
    aiSummary: '',
    folderId: typeof folderId === 'string' && folderId ? folderId : null,
    createdAt: now,
    updatedAt: now,
  };
}

export function chapterFoldersEnabled(book) {
  const chapterCount = Number(book?.chapterCount);
  const wordCount = Number(book?.wordCount);
  return (
    Number.isFinite(chapterCount) &&
    Number.isFinite(wordCount) &&
    chapterCount > 1 &&
    wordCount > CHAPTER_FOLDER_MIN_WORDS
  );
}

export function chapterTitleAt(content, chapterIndex) {
  const chapters = Array.isArray(content?.chapters) ? content.chapters : [];
  const title = clean(chapters[chapterIndex]?.title, 120);
  return title || `第 ${chapterIndex + 1} 章`;
}

/**
 * 为满足「多章节 + 万字」条件的书籍补齐章节文件夹。
 * 直接修改 data.folders，返回是否有变化，由调用方决定何时落盘。
 */
export function ensureChapterFolders(data, book, content) {
  if (!Array.isArray(data.folders)) data.folders = [];
  if (!chapterFoldersEnabled(book)) return { changed: false, folders: data.folders };
  const chapterCount = Number(book.chapterCount);
  const now = new Date().toISOString();
  let changed = false;
  for (let chapterIndex = 0; chapterIndex < chapterCount; chapterIndex += 1) {
    const name = chapterTitleAt(content, chapterIndex);
    let folder = data.folders.find(
      (item) =>
        item &&
        item.bookId === book.id &&
        item.kind === 'chapter' &&
        item.chapterIndex === chapterIndex,
    );
    if (!folder) {
      folder = {
        id: crypto.randomUUID(),
        bookId: book.id,
        name,
        chapterIndex,
        kind: 'chapter',
        createdAt: now,
        updatedAt: now,
      };
      data.folders.push(folder);
      changed = true;
    } else if (folder.name !== name) {
      folder.name = name;
      folder.updatedAt = now;
      changed = true;
    }
  }
  return { changed, folders: data.folders };
}

export function defaultFolderId(book, folders, chapterIndex) {
  if (!chapterFoldersEnabled(book)) return null;
  if (!Number.isInteger(chapterIndex)) return null;
  const folder = (Array.isArray(folders) ? folders : []).find(
    (item) =>
      item &&
      item.bookId === book.id &&
      item.kind === 'chapter' &&
      item.chapterIndex === chapterIndex,
  );
  return folder?.id || null;
}

export function validFolderForBook(folders, bookId, folderId) {
  if (typeof folderId !== 'string' || !folderId) return null;
  const folder = (Array.isArray(folders) ? folders : []).find(
    (item) => item && item.id === folderId && item.bookId === bookId,
  );
  return folder || null;
}

export function sortFolders(folders) {
  return (Array.isArray(folders) ? folders : [])
    .filter((folder) => folder && folder.id)
    .slice()
    .sort((a, b) => {
      const aChapter = a.kind === 'chapter' && Number.isInteger(a.chapterIndex);
      const bChapter = b.kind === 'chapter' && Number.isInteger(b.chapterIndex);
      if (aChapter !== bChapter) return aChapter ? -1 : 1;
      if (aChapter && a.chapterIndex !== b.chapterIndex) {
        return a.chapterIndex - b.chapterIndex;
      }
      const aTime = timeOf(a.createdAt);
      const bTime = timeOf(b.createdAt);
      if (aTime !== bTime) return aTime - bTime;
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
    });
}

export function bookFolders(folders, bookId) {
  return sortFolders(
    (Array.isArray(folders) ? folders : []).filter(
      (folder) => folder && folder.bookId === bookId,
    ),
  );
}

/**
 * 安全文件名：去掉 Windows 非法字符、控制字符、首尾点和空格，限制长度。
 * 每本书的导出文件名为 `安全书名_notes.docx`，不含 bookId。
 */
export function safeNotesFileName(title) {
  let base = String(title || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '');
  if (!base) base = '未命名';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base = `_${base}`;
  const chars = Array.from(base);
  if (chars.length > FILENAME_TITLE_MAX) {
    base = chars.slice(0, FILENAME_TITLE_MAX).join('').trim().replace(/[. ]+$/g, '') || '未命名';
  }
  return `${base}_notes.docx`;
}

function chapterTextFor(content, chapterIndex, page) {
  const chapters = Array.isArray(content?.chapters) ? content.chapters : [];
  if (Number.isInteger(chapterIndex) && chapterIndex >= 0 && chapters[chapterIndex]) {
    return String(chapters[chapterIndex].text || '');
  }
  // PDF 的笔记往往没有 chapterIndex，用 page 对应章节正文（PDF 每页即一个章节）。
  if (!Number.isInteger(chapterIndex) && Number.isInteger(page) && page > 0 && chapters[page - 1]) {
    return String(chapters[page - 1].text || '');
  }
  return '';
}

function normalizeForSearch(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export function findQuoteOffset(text, quote) {
  const source = normalizeForSearch(text);
  const needle = normalizeForSearch(quote);
  if (!source || !needle) return null;
  const index = source.indexOf(needle);
  if (index >= 0) return index;
  // PDF / Word 抽取的正文常把原文断行，退化为去掉所有空白再匹配。
  const compactSource = source.replace(/\s+/g, '');
  const compactNeedle = needle.replace(/\s+/g, '');
  if (!compactNeedle) return null;
  const compactIndex = compactSource.indexOf(compactNeedle);
  return compactIndex >= 0 ? compactIndex : null;
}

function positionFor(note, content) {
  const chapterIndex = Number.isInteger(note.chapterIndex) ? note.chapterIndex : null;
  const page = Number.isInteger(note.page) ? note.page : null;
  const text = chapterTextFor(content, chapterIndex, page);
  const quote = String(note.quote || '').trim();
  const quoteOffset = quote ? findQuoteOffset(text, quote) : null;
  let sortChapter = Number.POSITIVE_INFINITY;
  if (chapterIndex !== null) sortChapter = chapterIndex;
  // 没有章节正文的 PDF：按 page 排序。
  else if (page !== null) sortChapter = page - 1;
  return { chapterIndex, page, quoteOffset, sortChapter };
}

/**
 * 服务端返回笔记时的稳定排序：
 * 1. 带 quote 的笔记按 chapterIndex（PDF 按 page）、再按 quote 在正文中首次出现位置排序；
 * 2. 不带 quote 的笔记按 createdAt 顺序插入到引用笔记之间；
 * 3. 返回时附带 sortIndex / quoteOffset，供前端直接排序。
 */
export function sortNotesForBook(notes, content) {
  const prepared = (Array.isArray(notes) ? notes : []).map((note, order) => ({
    note,
    order,
    created: timeOf(note.createdAt),
    hasQuote: Boolean(String(note.quote || '').trim()),
    ...positionFor(note, content),
  }));
  const anchors = prepared
    .filter((entry) => entry.hasQuote)
    .sort((a, b) => {
      if (a.sortChapter !== b.sortChapter) return a.sortChapter < b.sortChapter ? -1 : 1;
      const aOffset = Number.isInteger(a.quoteOffset) ? a.quoteOffset : Number.MAX_SAFE_INTEGER;
      const bOffset = Number.isInteger(b.quoteOffset) ? b.quoteOffset : Number.MAX_SAFE_INTEGER;
      if (aOffset !== bOffset) return aOffset - bOffset;
      if (a.created !== b.created) return a.created - b.created;
      return a.order - b.order;
    });
  const loose = prepared
    .filter((entry) => !entry.hasQuote)
    .sort((a, b) => a.created - b.created || a.order - b.order);

  const ordered = [];
  let looseIndex = 0;
  for (const anchor of anchors) {
    while (looseIndex < loose.length && loose[looseIndex].created <= anchor.created) {
      ordered.push(loose[looseIndex]);
      looseIndex += 1;
    }
    ordered.push(anchor);
  }
  while (looseIndex < loose.length) {
    ordered.push(loose[looseIndex]);
    looseIndex += 1;
  }

  return ordered.map((entry, index) =>
    noteSummary(entry.note, {
      sortIndex: index,
      quoteOffset: entry.quoteOffset,
    }),
  );
}

export { FOLDER_NAME_MAX, hasOwn };

function extractJson(text) {
  const cleaned = String(text || '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('AI 没有返回有效 JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

export async function organizeBookNotes(bookId, bookTitle) {
  const settings = await getSettings();
  if (!resolveAi(settings).configured) {
    throw new AIError('AI 分类笔记需要先在设置中配置模型。', 'AI_NOT_CONFIGURED', 400);
  }
  const data = await getNotesData();
  const notes = data.items.filter((note) => note.bookId === bookId).slice(0, 120);
  if (!notes.length) {
    throw new AIError('这本书还没有笔记，先记录几条再让 AI 整理。', 'NO_NOTES', 400);
  }
  const payload = notes.map((note) => ({
    id: note.id,
    quote: note.quote?.slice(0, 600) || '',
    content: note.content?.slice(0, 1200) || '',
    chapter: note.chapterTitle || '',
    category: note.category || '未分类',
  }));
  const messages = [
    {
      role: 'system',
      content:
        '你是学术阅读笔记整理助手。只输出 JSON，不要输出 Markdown。要把同一本书的零散笔记按主题分类、起标题、写摘要，不得编造笔记和原文中不存在的内容。',
    },
    {
      role: 'user',
      content: `书名：《${bookTitle}》\n请整理下面的读书笔记。\n输出格式：\n{"overview":"全书笔记的整理概览，2-3句","categories":[{"name":"分类名","summary":"该分类的简要说明","notes":[{"id":"原笔记id","title":"精简标题","summary":"这条笔记的凝练摘要"}]}]}\n要求：\n1. 分类 3-6 个，名称使用学术化中文；\n2. 每条笔记必须保留原 id，不能遗漏；\n3. 标题不超过 24 字，摘要不超过 90 字；\n4. 只巩固和归类已有信息，不要新增原文没有的观点。\n\n笔记：\n${JSON.stringify(payload)}`,
    },
  ];
  const result = await callAI(messages, {
    temperature: 0.2,
    maxTokens: 3000,
    timeout: 120000,
  });
  let parsed;
  try {
    parsed = extractJson(result.content);
  } catch {
    throw new AIError('AI 返回的笔记分类格式不可用，请重试。', 'AI_INVALID_NOTES', 502);
  }
  const byId = new Map(notes.map((note) => [note.id, note]));
  const categories = [];
  const now = new Date().toISOString();
  for (const category of Array.isArray(parsed.categories) ? parsed.categories.slice(0, 8) : []) {
    const name = clean(category.name, 40) || '未分类';
    categories.push({ name, summary: clean(category.summary, 300) });
    for (const item of Array.isArray(category.notes) ? category.notes : []) {
      const note = byId.get(String(item.id || ''));
      if (!note) continue;
      note.category = name;
      note.aiTitle = clean(item.title, 80);
      note.aiSummary = clean(item.summary, 300);
      note.updatedAt = now;
    }
  }
  const overview = clean(parsed.overview, 1000);
  data.analyses[bookId] = { overview, categories, updatedAt: now };
  return { data, analysis: data.analyses[bookId], categories };
}

export function groupNotesForExport(notes, analysis) {
  const categories = analysis?.categories || [];
  return {
    overview: analysis?.overview || '',
    categories,
    notes: notes.map((note) => ({
      ...note,
      category: note.category || '未分类',
    })),
  };
}
