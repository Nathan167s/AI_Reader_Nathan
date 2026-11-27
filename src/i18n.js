const MESSAGES = {
  zh: {
    'nav.library': '书架',
    'nav.ask': '问答',
    'nav.notes': '笔记',
    'nav.maps': '导图',
    'nav.concepts': '概念',
    'nav.settings': '设置',
    'nav.import': '导入',
    'nav.local': '本地',
    'notes.title': '笔记',
    'notes.subtitle': '按书籍与章节存放',
    'notes.empty': '还没有笔记',
    'notes.emptyHint': '在阅读器里选中文字，添加到笔记，或直接标记原文。',
    'notes.goRead': '去阅读并摘录',
    'notes.openBook': '打开书',
    'notes.chapter': '章节',
    'notes.thought': '想法',
    'notes.editThought': '编辑想法',
    'settings.language': '界面语言',
    'settings.languageHint': '选择界面导航与按钮的显示语言。',
    'settings.zh': '中文',
    'settings.en': 'English',
    'settings.themeSection': '界面主题',
    'reader.search': '搜索',
    'reader.qa': '问答',
    'reader.map': '导图',
    'reader.notes': '笔记',
    'reader.back': '返回书架',
    'reader.toc': '目录',
    'qa.placeholder': '针对原文提问、解读或出题…',
  },
  en: {
    'nav.library': 'Library',
    'nav.ask': 'Ask',
    'nav.notes': 'Notes',
    'nav.maps': 'Maps',
    'nav.concepts': 'Concepts',
    'nav.settings': 'Settings',
    'nav.import': 'Import',
    'nav.local': 'Local',
    'notes.title': 'Notes',
    'notes.subtitle': 'Organized by book and chapter',
    'notes.empty': 'No notes yet',
    'notes.emptyHint': 'Select text while reading to add a note or highlight.',
    'notes.goRead': 'Read & excerpt',
    'notes.openBook': 'Open book',
    'notes.chapter': 'Chapter',
    'notes.thought': 'Thought',
    'notes.editThought': 'Edit thought',
    'settings.language': 'Language',
    'settings.languageHint': 'Choose the language for navigation and controls.',
    'settings.zh': '中文',
    'settings.en': 'English',
    'settings.themeSection': 'Interface theme',
    'reader.search': 'Search',
    'reader.qa': 'Ask',
    'reader.map': 'Map',
    'reader.notes': 'Notes',
    'reader.back': 'Back to library',
    'reader.toc': 'Contents',
    'qa.placeholder': 'Ask about the selected text…',
  },
};

export function translate(language, key, fallback = '') {
  return MESSAGES[language === 'en' ? 'en' : 'zh'][key] || fallback || key;
}

const UI_EN = {
  书架: 'Library',
  问答: 'Ask',
  笔记: 'Notes',
  导图: 'Maps',
  概念: 'Concepts',
  设置: 'Settings',
  导入: 'Import',
  本地: 'Local',
  搜索: 'Search',
  目录: 'Contents',
  返回书架: 'Back to library',
  阅读台近况: 'Your desk',
  全部藏书: 'All books',
  导入内容: 'Import content',
  继续阅读: 'Continue reading',
  添加新内容: 'Add content',
  '搜索书名、作者或正文…': 'Search title, author, or text…',
  阅读外观: 'Reading appearance',
  界面主题: 'Interface theme',
  界面语言: 'Interface language',
  数据与隐私: 'Data & privacy',
  快捷键: 'Shortcuts',
  关于: 'About',
  语言: 'Language',
  中文: '中文',
  常规设置: 'General',
  阅读设置: 'Reading',
  保存设置: 'Save settings',
  保存: 'Save',
  取消: 'Cancel',
  编辑: 'Edit',
  删除: 'Delete',
  关闭: 'Close',
  新建分组: 'New folder',
  打开存储文件夹: 'Open notes folder',
  导出: 'Export',
  '导出 Word': 'Export Word',
  全选: 'Select all',
  未分组: 'Ungrouped',
  想法: 'Thought',
  摘录: 'Excerpt',
  编辑笔记: 'Edit note',
  所有书: 'All books',
  参考原文: 'Sources',
  参考来源: 'Sources',
  重新生成: 'Regenerate',
  修改问题: 'Edit question',
  严格素材: 'Strict source',
  自由拓展: 'Free expansion',
  联网补充: 'Web search',
  新对话: 'New chat',
  问答设置: 'Ask settings',
  收起设置: 'Hide settings',
  发送: 'Send',
  连接一个会读书的模型: 'Connect a reading model',
  '配置后，快捷问答会基于原文归纳回答，思维导图也可由 AI 深度提炼。不配置也能使用全部阅读与本地检索功能。':
    'Once configured, Q&A can summarize from the text and maps can be refined by AI. Reading and local retrieval work without a model.',
  已配置: 'Configured',
  推荐: 'Recommended',
  自定义: 'Custom',
  '推荐。中文阅读与结构化整理表现稳定。': 'Recommended. Stable for Chinese reading and structured notes.',
  'API 地址': 'API endpoint',
  模型: 'Model',
  'API Key': 'API Key',
  'Key 保存在本机 data/settings.json，不会发送给第三方，只会用于你选择的 AI 服务。':
    'The key is stored locally in data/settings.json. It is only sent to the AI service you choose.',
  保存设置: 'Save settings',
  测试连接: 'Test connection',
  '清除本机 Key': 'Clear local key',
  仅本机保存: 'Stored locally only',
  '切换整个工作台与阅读器的基础色调。阅读外观中的纸张设置保持独立，不会改动。':
    'Choose the base palette for the workspace and reader. Paper settings in Reading appearance stay independent.',
  暖色暗调: 'Warm dark',
  当前暖色界面: 'Current warm interface',
  暖色亮调: 'Warm light',
  暖纸色亮色界面: 'Warm paper light interface',
  学术暗调: 'Academic dark',
  '中性蓝黑，默认': 'Neutral blue-black, default',
  学术亮调: 'Academic light',
  中性蓝白: 'Neutral blue-white',
  '切换导航、按钮与界面标签的语言。书籍正文和已有笔记内容不会被翻译。':
    'Change the language of navigation, buttons, and labels. Book text and existing notes are never translated.',
  当前界面: 'Current interface',
  '书籍正文和已有笔记内容不会被翻译。': 'Book text and existing notes are never translated.',
  '这些设置会同步到阅读器，只影响这台电脑上的显示。':
    'These settings apply to the reader on this device only.',
  恢复默认: 'Reset defaults',
  纸张: 'Paper',
  阅读背景与字色: 'Background and ink',
  墨纸: 'Ink paper',
  冷灰: 'Cool grey',
  暖夜: 'Warm night',
  深林: 'Deep forest',
  字号: 'Font size',
  行距: 'Line height',
  版心宽度: 'Measure width',
  窄: 'Narrow',
  中: 'Medium',
  宽: 'Wide',
  PREVIEW: 'PREVIEW',
  把光留给句子: 'Leave room for the sentence',
  '阅读不是把文字从纸上搬进脑子，而是允许一个陌生的声音，在自己的生活里停留得久一点。':
    'Reading is not moving words into the mind; it is letting a stranger’s voice stay a little longer.',
  数据与隐私: 'Data & privacy',
  快捷键: 'Shortcuts',
  关于: 'About',
  'N Pages 是本地优先的。书架、摘录、问答记录和思维导图都保存在项目目录里，不需要注册账号。':
    'N Pages is local-first. Your library, excerpts, Q&A, and maps live in the project data folder.',
  本地优先: 'Local first',
  继续上次的阅读: 'Continue where you left off',
  去问点什么: 'Ask something',
  概念树: 'Concept tree',
  '从不同书的原文里提取概念、引文与关系，独立于单本书笔记。':
    'Extract concepts, quotes, and relationships across books.',
  进入概念树: 'Open concept tree',
  从几本书里长出一棵概念树: 'Grow a concept tree from several books',
  '选定主题与书籍，AI 会带原书引文梳理关系': 'Choose a theme and books; AI will organize the source relationships.',
  开始梳理: 'Start mapping',
  本藏书: 'books',
  字等待被读: 'words to read',
  张思维导图: 'maps',
  段问答: 'Q&A threads',
  '中午好，今天读点什么？': 'Good afternoon. What shall we read?',
  '早上好，今天读点什么？': 'Good morning. What shall we read?',
  '下午好，今天读点什么？': 'Good afternoon. What shall we read?',
  '晚上好，今天读点什么？': 'Good evening. What shall we read?',
  私人藏书: 'Personal library',
  文本: 'Text',
  网页: 'Web',
  数据占用: 'Data usage',
  存在哪里: 'Where data lives',
  '书籍原始文件、解析正文、思维导图与对话都在项目的 data/ 目录。删除书籍时，对应文件会一并移除。':
    'Original files, parsed text, maps, and chats live in the project data folder. Deleting a book removes its files.',
  什么会离开本机: 'What leaves the device',
  '只有在你配置 AI 并提问时，命中的原文片段才会发送给所选的 AI 服务。阅读、搜索、本地导图生成都不联网。':
    'Only matched excerpts are sent to your chosen AI when you ask. Reading, search, and local maps stay offline.',
  备份方式: 'Backup',
  '复制整个 data/ 文件夹即可迁移书架。思维导图也可以在编辑器里单独导出 PNG、SVG、Markdown 或 JSON。':
    'Copy the whole data folder to migrate the library. Maps can also be exported as PNG, SVG, Markdown, or JSON.',
  让手比眼快一点: 'Move faster than your eyes',
  全局聚焦搜索: 'Global focused search',
  在书中搜索: 'Search inside a book',
  选中文字后右键: 'Right-click selected text',
  '快捷搜索 / 提问': 'Quick search / ask',
  阅读时切换章节: 'Switch chapter while reading',
  导图中添加子节点: 'Add child node in a map',
  导图中添加同级节点: 'Add sibling node in a map',
  导图中编辑节点文字: 'Edit node text in a map',
  撤销导图修改: 'Undo map edit',
  '一个把阅读、提问与结构化思考放在一起的本地工作台。支持 TXT、PDF、Word、HTML、EPUB 与微信公众号文章。':
    'A local workbench for reading, asking, and structured thinking. Supports TXT, PDF, Word, HTML, EPUB, and WeChat articles.',
  '返回 AI 设置': 'Back to AI settings',
};


const originalText = new WeakMap();
const UI_EN_PATTERNS = [
  [/^书架上有\s*(\d+)\s*本书，慢慢读，比较快。$/, '$1 books on the shelf. Slow reading still gets you further.'],
  [/^(\d+)\s*本藏书$/, '$1 books'],
  [/^(\d+(?:\.\d+)?\s*万?)\s*字等待被读$/, '$1 words to read'],
  [/^(\d+)\s*张思维导图$/, '$1 maps'],
  [/^(\d+)\s*段问答$/, '$1 Q&A threads'],
  [/^(PDF|Word|网页|Web)\s*·\s*(\d+)\s*节$/, '$1 · $2 sections'],
];
const SKIP_SELECTOR =
  '.article-body, .qa-markdown, .book-cover, .note-excerpt, .note-thought, .web-sources, .map-node, .map-canvas, textarea, input, script, style, code, pre';

function translateTextNode(node, language) {
  if (!node?.nodeValue || !node.nodeValue.trim()) return;
  const parent = node.parentElement;
  if (parent?.closest(SKIP_SELECTOR)) return;
  if (language !== 'en') {
    if (originalText.has(node)) node.nodeValue = originalText.get(node);
    return;
  }
  if (!originalText.has(node)) originalText.set(node, node.nodeValue);
  const raw = node.nodeValue;
  const key = raw.trim();
  if (UI_EN[key]) {
    node.nodeValue = raw.replace(key, UI_EN[key]);
    return;
  }
  for (const [pattern, replacement] of UI_EN_PATTERNS) {
    if (pattern.test(key)) {
      node.nodeValue = raw.replace(key, key.replace(pattern, replacement));
      return;
    }
  }
}

export function localizeDom(root, language) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => translateTextNode(node, language));
}

