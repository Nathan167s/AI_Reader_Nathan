import crypto from 'node:crypto';
import { callAI, resolveAi } from './ai.js';
import { getSettings, getLibrary, getBookContent } from './store.js';
import { retrieveContext } from './retrieval.js';

function clean(value, max = 2000) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function parseJson(text) {
  const cleaned = String(text || '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('AI 没有返回有效 JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function quoteFromSource(source) {
  if (!source) return null;
  return {
    bookId: source.bookId,
    bookTitle: source.bookTitle,
    chapterIndex: source.chapterIndex,
    chapterTitle: source.chapterTitle,
    page: source.page || null,
    text: clean(source.text || source.snippet, 600),
  };
}

function normalizeNode(raw, sources, depth = 0, used = new Set()) {
  if (!raw || depth > 5) return null;
  let concept = clean(raw.concept || raw.text || raw.name, 80);
  if (!concept) return null;
  if (used.has(concept)) return null;
  used.add(concept);
  const refs = Array.isArray(raw.refs) ? raw.refs : Array.isArray(raw.quoteRefs) ? raw.quoteRefs : [];
  const quotes = refs
    .map((ref) => quoteFromSource(sources[Number(ref) - 1]))
    .filter(Boolean);
  if (!quotes.length && Array.isArray(raw.quotes)) {
    raw.quotes.slice(0, 3).forEach((quote) => {
      if (quote?.text) {
        quotes.push({
          bookId: quote.bookId || '',
          bookTitle: quote.bookTitle || '',
          chapterIndex: quote.chapterIndex ?? null,
          chapterTitle: quote.chapterTitle || '',
          page: quote.page || null,
          text: clean(quote.text, 600),
        });
      }
    });
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) : crypto.randomUUID().slice(0, 10),
    concept,
    definition: clean(raw.definition || raw.summary, 1200),
    relation: clean(raw.relation || raw.relationLabel, 200),
    quotes: quotes.slice(0, 3),
    children: Array.isArray(raw.children)
      ? raw.children
          .slice(0, 8)
          .map((child) => normalizeNode(child, sources, depth + 1, used))
          .filter(Boolean)
      : [],
  };
}

function localTree(topic, sources) {
  const root = {
    id: crypto.randomUUID().slice(0, 10),
    concept: topic,
    definition: sources[0]?.snippet || '从选定书籍中提取的概念关系。',
    relation: '',
    quotes: sources.slice(0, 2).map(quoteFromSource).filter(Boolean),
    children: [],
  };
  const moves = [
    ['问题的起点', '这一概念从什么现实或文本问题出发。'],
    ['核心主张', '材料对这个问题给出的中心判断。'],
    ['理由与展开', '支持中心判断的主要理由、例证或历史线索。'],
    ['转折与张力', '材料内部的反例、限制或不同解释。'],
    ['综合判断', '把前提、理由与限制收束成什么结论。'],
  ];
  moves.forEach(([label, relation], index) => {
    const source = sources[index];
    if (!source) return;
    root.children.push({
      id: crypto.randomUUID().slice(0, 10),
      concept: label,
      definition: clean(source.snippet, 500),
      relation,
      quotes: [quoteFromSource(source)].filter(Boolean),
      children: [],
    });
  });
  return root;
}

export async function generateConceptTree({ topic, bookIds = [], mode = 'ai' }) {
  const cleanTopic = clean(topic, 120);
  if (!cleanTopic) throw new Error('请输入要梳理的概念或主题');
  const settings = await getSettings();
  const aiReady = resolveAi(settings).configured;
  const context = await retrieveContext(cleanTopic, bookIds, {
    limit: 10,
    perBookLimit: 4,
    charBudget: 16000,
    orderByChapter: true,
  });
  if (!context.sources.length) {
    throw new Error('没有在所选的书中检索到与该概念相关的原文，请换一个关键词或扩大书籍范围。');
  }
  let warning = '';
  if (mode === 'ai' && aiReady) {
    try {
      const messages = [
        {
          role: 'system',
          content:
            '你是学术概念发展整理助手。你要把材料整理成一条清楚、简洁、可检验的论证发展链，而不是同义词分类树。只能基于提供的原书片段，不能编造原文，也不能把模型记忆伪装成原书引文。只输出 JSON。',
        },
        {
          role: 'user',
          content: `请围绕「${cleanTopic}」整理一个清楚的“概念发展论证结构”。\n\n输出 JSON：\n{"title":"${cleanTopic}","description":"用一句话写出整条论证主线","root":{"concept":"${cleanTopic}","definition":"核心命题或问题（1-2 句）","relation":"","refs":[1,2],"children":[{"concept":"论证环节名称","definition":"这一环节的简洁论证，不要堆砌术语","relation":"它如何承接上一环节（起点/前提/推进/转折/反驳/综合）","refs":[3],"children":[]}]}}\n\n要求：\n1. 根节点写清“要回答的问题/中心命题”；\n2. 一级节点按论证发展的先后顺序排列，3-6 个为宜；建议顺序：问题起点 → 核心主张 → 理由与证据 → 转折/反例 → 综合；\n3. 每个节点 definition 用 1-2 句说明“它主张什么、为什么能承接上一步”，不要写百科全书式长段；\n4. relation 必须是清晰的逻辑动作（如“从……提出问题”“由此推出”“用来回应……”“但受……限制”“综合为……”）；\n5. 只有真正需要展开时才加二级节点，总节点不超过 15 个；\n6. refs 必须引用下方原文编号，每个节点至少 1 条；\n7. description 是一句话主线，让人一眼看懂论证走向；\n8. 只输出 JSON，不要 Markdown。\n\n原书片段：\n${context.context}`,
        },
      ];
      const result = await callAI(messages, {
        temperature: 0.25,
        maxTokens: 3200,
        timeout: 120000,
      });
      const parsed = parseJson(result.content);
      const root = normalizeNode(parsed.root || parsed, context.sources);
      if (!root) throw new Error('AI 返回的概念树为空');
      return {
        title: clean(parsed.title || cleanTopic, 120),
        description: clean(parsed.description, 1000),
        root,
        mode: 'ai',
        warning: '',
      };
    } catch (err) {
      warning = `AI 概念树生成未成功，已使用本地概念提取：${err.message}`;
    }
  }
  return {
    title: cleanTopic,
    description: `围绕「${cleanTopic}」的论证发展：从问题起点出发，经核心主张与理由展开，在转折中收束为综合判断。`,
    root: localTree(cleanTopic, context.sources),
    mode: 'local',
    warning: warning || (mode === 'ai' && !aiReady ? '尚未配置 AI，已使用本地提取。' : ''),
  };
}

export function summarizeConcept(tree) {
  const count = (node) => 1 + (node.children || []).reduce((sum, child) => sum + count(child), 0);
  return {
    id: tree.id,
    title: tree.title,
    description: tree.description,
    bookIds: tree.bookIds || [],
    bookTitles: tree.bookTitles || [],
    createdAt: tree.createdAt,
    updatedAt: tree.updatedAt,
    nodeCount: count(tree.root || {}),
    quoteCount: (() => {
      let total = 0;
      const walk = (node) => {
        total += node.quotes?.length || 0;
        (node.children || []).forEach(walk);
      };
      walk(tree.root || {});
      return total;
    })(),
  };
}

export function normalizeConceptRoot(root) {
  return normalizeNode(root, [], 0, new Set()) || {
    id: crypto.randomUUID().slice(0, 10),
    concept: '新概念',
    definition: '',
    relation: '',
    quotes: [],
    children: [],
  };
}
