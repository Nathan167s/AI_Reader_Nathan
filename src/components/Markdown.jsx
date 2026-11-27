import { useMemo } from 'react';
import DOMPurify from 'dompurify';
import katex from 'katex';
import { marked } from 'marked';
import 'katex/dist/katex.min.css';

marked.setOptions({ gfm: true, breaks: true });

const MATH_PATTERN =
  /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$\n]+?\$)/g;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isLikelyMath(latex) {
  return /\\[a-zA-Z]+|[=<>≈≤≥^_+*/∑∫√∞±]|[\u0370-\u03ff]|\b[a-zA-Z]\b/.test(latex);
}

/**
 * Protect math before Markdown parsing.
 *
 * Without this, marked interprets underscores inside LaTeX as emphasis and
 * splits `$$` blocks at line breaks (`breaks: true`). The protected tokens
 * survive Markdown/sanitizing; KaTeX output is substituted afterwards.
 */
function protectMath(source) {
  const formulas = [];
  const text = String(source || '').replace(MATH_PATTERN, (match) => {
    let latex = '';
    let display = false;
    if (match.startsWith('$$') && match.endsWith('$$')) {
      latex = match.slice(2, -2);
      display = true;
    } else if (match.startsWith('\\[') && match.endsWith('\\]')) {
      latex = match.slice(2, -2);
      display = true;
    } else if (match.startsWith('\\(') && match.endsWith('\\)')) {
      latex = match.slice(2, -2);
    } else {
      latex = match.slice(1, -1);
      // Avoid treating prose such as "$5 and $10" as inline math.
      if (!isLikelyMath(latex)) return match;
    }
    const token = `@@PAGENEST_MATH_${formulas.length}@@`;
    formulas.push({ token, latex: latex.trim(), display });
    return token;
  });
  return { text, formulas };
}

function renderFormula(formula) {
  try {
    return katex.renderToString(formula.latex, {
      displayMode: formula.display,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
      errorColor: '#b04a3a',
    });
  } catch {
    return `<code>${escapeHtml(formula.latex)}</code>`;
  }
}

export default function Markdown({ content, className = '' }) {
  const html = useMemo(() => {
    const protectedContent = protectMath(content || '');
    let raw = '';
    try {
      raw = marked.parse(protectedContent.text);
    } catch {
      raw = escapeHtml(protectedContent.text);
    }
    let safe = DOMPurify.sanitize(raw, { FORBID_ATTR: ['target'] });
    for (const formula of protectedContent.formulas) {
      safe = safe.split(formula.token).join(renderFormula(formula));
    }
    return safe;
  }, [content]);

  return (
    <div
      className={`markdown ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
