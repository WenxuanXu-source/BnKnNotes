/* A deliberately small Markdown renderer for notes and comments.
   Raw HTML is always escaped; only http(s), mailto, root-relative and hash
   links are allowed. */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

function safeHref(value) {
  const href = String(value || '').trim();
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(href)) return href;
  return '';
}

function decorate(html) {
  return html
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
}

function inline(source) {
  const tokens = [];
  let text = String(source || '');
  text = text.replace(/`([^`]+)`/g, (_, code) => {
    tokens.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000${tokens.length - 1}\u0001`;
  });
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
    const href = safeHref(url);
    if (!href) return label;
    tokens.push(`<a href="${escapeAttr(href)}" target="_blank" rel="noopener">${decorate(escapeHtml(label))}</a>`);
    return `\u0000${tokens.length - 1}\u0001`;
  });
  text = decorate(escapeHtml(text));
  return text.replace(/\u0000(\d+)\u0001/g, (_, index) => tokens[Number(index)] || '');
}

const LIST_RE = /^\s*([-*+]|\d+\.)\s+(.*)$/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const QUOTE_RE = /^\s*>\s?/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_RE = /^```/;

export function renderMarkdown(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }

    if (FENCE_RE.test(line)) {
      index += 1;
      const code = [];
      while (index < lines.length && !FENCE_RE.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      output.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    const heading = line.match(HEADING_RE);
    if (heading) {
      const level = heading[1].length;
      output.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`);
      index += 1;
      continue;
    }

    if (HR_RE.test(line)) {
      output.push('<hr>');
      index += 1;
      continue;
    }

    if (QUOTE_RE.test(line)) {
      const buffer = [];
      while (index < lines.length && QUOTE_RE.test(lines[index])) {
        buffer.push(lines[index].replace(QUOTE_RE, ''));
        index += 1;
      }
      output.push(`<blockquote>${renderMarkdown(buffer.join('\n'))}</blockquote>`);
      continue;
    }

    const listItem = line.match(LIST_RE);
    if (listItem) {
      const ordered = /\d/.test(listItem[1]);
      const items = [];
      while (index < lines.length) {
        const item = lines[index].match(LIST_RE);
        if (!item) break;
        items.push(`<li>${inline(item[2].trim())}</li>`);
        index += 1;
      }
      const tag = ordered ? 'ol' : 'ul';
      output.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }

    const paragraph = [];
    while (index < lines.length) {
      const current = lines[index];
      if (!current.trim()) break;
      if (FENCE_RE.test(current) || HEADING_RE.test(current) || QUOTE_RE.test(current) || HR_RE.test(current) || LIST_RE.test(current)) break;
      paragraph.push(current.trim());
      index += 1;
    }
    if (paragraph.length) output.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
  }

  return output.join('\n');
}

export function plainExcerpt(source, length = 180) {
  return String(source || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, length);
}
