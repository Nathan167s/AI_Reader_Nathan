import {
  LibraryBig,
  MessageCircleQuestion,
  Network,
  NotebookPen,
  Plus,
  Settings,
  Sparkles,
  TreePine,
} from 'lucide-react';
import { useApp } from '../context.jsx';
import { navigate } from '../utils.js';
import { translate } from '../i18n.js';

const NAV = [
  { id: 'library', key: 'nav.library', icon: LibraryBig, path: '/library' },
  { id: 'ask', key: 'nav.ask', icon: MessageCircleQuestion, path: '/ask' },
  { id: 'notes', key: 'nav.notes', icon: NotebookPen, path: '/notes' },
  { id: 'maps', key: 'nav.maps', icon: Network, path: '/maps' },
  { id: 'concepts', key: 'nav.concepts', icon: TreePine, path: '/concepts' },
];

export default function Sidebar({ current }) {
  const { setImportOpen, settings, prefs } = useApp();
  const language = prefs?.language || 'zh';
  const active = current === 'reader' ? 'library' : current;
  return (
    <aside className="sidebar">
      <button
        type="button"
        className="brand"
        onClick={() => navigate('/library')}
        aria-label="N Pages"
      >
        <span className="brand-glyph">N</span>
        <span className="brand-word">N Pages</span>
      </button>

      <nav className="side-nav" aria-label="Main navigation">
        {NAV.map((item) => {
          const Icon = item.icon;
          const label = translate(language, item.key);
          return (
            <button
              key={item.id}
              type="button"
              className={`side-link ${active === item.id ? 'is-active' : ''}`}
              onClick={() => navigate(item.path)}
              title={label}
            >
              <span className="side-icon"><Icon size={20} strokeWidth={1.8} /></span>
              <span className="side-label">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="side-bottom">
        <button
          type="button"
          className="side-import"
          onClick={() => setImportOpen(true)}
          title={translate(language, 'nav.import')}
        >
          <Plus size={20} strokeWidth={1.9} />
          <span>{translate(language, 'nav.import')}</span>
        </button>
        <button
          type="button"
          className={`side-link side-settings ${active === 'settings' ? 'is-active' : ''}`}
          onClick={() => navigate('/settings')}
          title={translate(language, 'nav.settings')}
        >
          <span className="side-icon"><Settings size={20} strokeWidth={1.8} /></span>
          <span className="side-label">{translate(language, 'nav.settings')}</span>
        </button>
        <div className="local-badge" title="All data stays on this device">
          <span className="local-pulse" />
          <span>{translate(language, 'nav.local')}</span>
          {settings?.ai?.configured ? (
            <Sparkles size={12} className="ai-spark" />
          ) : null}
        </div>
      </div>
    </aside>
  );
}
