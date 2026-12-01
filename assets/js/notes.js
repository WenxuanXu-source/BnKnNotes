/* Wenxuan Xu's Notes — independent notes + citation comments.
   Notes live in this repository; comments are read from the Library catalogue. */

import { renderMarkdown, plainExcerpt } from './markdown.js';

const NOTES_URL = 'data/notes.json';
const CITATION_URLS = [
  'https://raw.githubusercontent.com/WenxuanXu-source/BnKnLibrary/main/data/citations.json',
  'https://cdn.jsdelivr.net/gh/WenxuanXu-source/BnKnLibrary@main/data/citations.json',
];
const LIBRARY_URL = 'https://library.wenxuanxu.uk/';
const SITE_TITLE = "Wenxuan Xu's Notes";

const state = {
  notes: [],
  categories: [],
  catMap: new Map(),
  citations: [],
  citationMap: new Map(),
  comments: [],
  citationsLoaded: false,
  view: 'notes',
  noteQuery: '',
  noteCategory: 'all',
  commentQuery: '',
  citationFilter: '',
  activeNote: null,
};

const $ = (selector) => document.querySelector(selector);
const notesGrid = $('#notes-grid');
const notesEmpty = $('#notes-empty');
const noteCount = $('#note-count');
const commentsList = $('#comments-list');
const commentsEmpty = $('#comments-empty');
const commentCount = $('#comment-count');
const filterBanner = $('#citation-filter');
const reader = $('#note-reader');
const notesView = $('#view-notes');
const commentsView = $('#view-comments');

const collator = new Intl.Collator('zh-Hant', { sensitivity: 'base', numeric: true });

/* ---------------- utilities ---------------- */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function asArray(value) {
  return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined && item !== '') : [];
}

function formatDate(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  if (!text) return '';
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

function yearOf(citation) {
  const match = String(citation?.year || '').match(/(1[5-9]\d{2}|20\d{2})/);
  return match ? match[1] : String(citation?.year || '').trim();
}

function authorsOf(citation) {
  return asArray(citation?.authors).join('、');
}

function timeOf(value) {
  const time = Date.parse(String(value || ''));
  return Number.isNaN(time) ? 0 : time;
}

function categoryName(id) {
  if (!id) return '';
  const category = state.catMap.get(String(id));
  return category ? category.name : String(id);
}

function showToast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { node.hidden = true; }, 2600);
}

/* ---------------- data ---------------- */

function normalizeNotesData(raw) {
  const categories = (Array.isArray(raw.categories) ? raw.categories : []).map((category) => ({
    id: String(category.id || category.name || ''),
    name: String(category.name || category.id || ''),
    description: String(category.description || ''),
    order: Number(category.order) || 0,
  })).filter((category) => category.id);
  const notes = (Array.isArray(raw.notes) ? raw.notes : []).map((note) => ({
    ...note,
    id: String(note.id || ''),
    title: String(note.title || '').trim(),
    slug: String(note.slug || note.id || '').trim(),
    summary: String(note.summary || '').trim(),
    body: String(note.body || ''),
    category: String(note.category || '').trim(),
    tags: asArray(note.tags).map(String),
    citationIds: asArray(note.citationIds).map(String),
    visibility: note.visibility === 'unlisted' ? 'unlisted' : 'public',
    createdAt: note.createdAt || note.updatedAt || '',
    updatedAt: note.updatedAt || note.createdAt || '',
  })).filter((note) => note.id && note.title);
  const known = new Set(categories.map((category) => category.id));
  for (const note of notes) {
    if (note.category && !known.has(note.category)) {
      known.add(note.category);
      categories.push({ id: note.category, name: note.category, description: '', order: 999 });
    }
  }
  categories.sort((a, b) => (a.order - b.order) || collator.compare(a.name, b.name));
  return { categories, notes };
}

function normalizeCitations(raw) {
  const citations = (Array.isArray(raw.citations) ? raw.citations : [])
    .filter((citation) => citation && citation.id && citation.title)
    .map((citation) => ({
      ...citation,
      id: String(citation.id),
      title: String(citation.title),
      authors: asArray(citation.authors).map(String),
      year: String(citation.year || '').trim(),
      type: citation.type || 'other',
      comments: asArray(citation.comments).map((comment, index) => ({
        id: String(comment.id || `${citation.id}-cmt-${index}`),
        body: String(comment.body || '').trim(),
        author: String(comment.author || 'Wenxuan Xu').trim(),
        createdAt: comment.createdAt || comment.updatedAt || '',
        updatedAt: comment.updatedAt || comment.createdAt || '',
      })).filter((comment) => comment.body),
    }));
  return citations;
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function loadNotes() {
  try {
    const raw = await fetchJson(NOTES_URL);
    const normalized = normalizeNotesData(raw);
    state.notes = normalized.notes;
    state.categories = normalized.categories;
    state.catMap = new Map(state.categories.map((category) => [category.id, category]));
    renderCategoryOptions();
    renderNotes();
    renderStats();
  } catch (error) {
    noteCount.textContent = '載入失敗';
    notesGrid.innerHTML = `<p class="empty">無法載入筆記（${escapeHtml(error.message)}）。</p>`;
    notesEmpty.hidden = true;
  }
}

async function loadCitations() {
  let lastError = null;
  for (const base of CITATION_URLS) {
    try {
      const separator = base.includes('?') ? '&' : '?';
      const raw = await fetchJson(`${base}${separator}t=${Date.now()}`);
      const citations = normalizeCitations(raw);
      state.citations = citations;
      state.citationMap = new Map(citations.map((citation) => [citation.id, citation]));
      state.comments = buildComments(citations);
      state.citationsLoaded = true;
      renderComments();
      renderNotes();
      renderStats();
      return;
    } catch (error) {
      lastError = error;
    }
  }
  state.citationsLoaded = false;
  commentCount.textContent = '無法讀取 Library 的 citation 資料';
  commentsList.innerHTML = `<p class="empty">無法從 Library 讀取 citation（${escapeHtml(lastError ? lastError.message : 'unknown')}）。評論暫不可用。</p>`;
  commentsEmpty.hidden = true;
  renderStats();
}

function buildComments(citations) {
  const comments = [];
  for (const citation of citations) {
    for (const comment of citation.comments) {
      comments.push({ ...comment, citation });
    }
  }
  comments.sort((a, b) => timeOf(b.createdAt || b.updatedAt) - timeOf(a.createdAt || a.updatedAt));
  return comments;
}

/* ---------------- stats ---------------- */

function renderStats() {
  const publicNotes = state.notes.filter((note) => note.visibility !== 'unlisted');
  const usedCategories = new Set(publicNotes.map((note) => note.category).filter(Boolean));
  $('#stat-notes').textContent = state.notes.length ? publicNotes.length.toLocaleString('en-GB') : '0';
  $('#stat-comments').textContent = state.citationsLoaded ? state.comments.length.toLocaleString('en-GB') : '—';
  const cited = new Set(state.comments.map((comment) => comment.citation.id));
  $('#stat-cited').textContent = state.citationsLoaded ? cited.size.toLocaleString('en-GB') : '—';
  $('#stat-categories').textContent = usedCategories.size.toLocaleString('en-GB');
}

/* ---------------- notes ---------------- */

function renderCategoryOptions() {
  const counts = new Map();
  for (const note of state.notes) {
    if (!note.category || note.visibility === 'unlisted') continue;
    counts.set(note.category, (counts.get(note.category) || 0) + 1);
  }
  const options = [...counts.entries()]
    .map(([id, count]) => ({ id, count, name: categoryName(id) }))
    .sort((a, b) => collator.compare(a.name, b.name))
    .map(({ id, name, count }) => `<option value="${escapeHtml(id)}">${escapeHtml(name)} (${count})</option>`);
  const select = $('#note-category');
  select.innerHTML = `<option value="all">全部類別</option>${options.join('')}`;
  select.value = state.noteCategory;
}

function noteHaystack(note) {
  const citations = note.citationIds.map((id) => state.citationMap.get(id)).filter(Boolean);
  return [
    note.title, note.summary, note.body, note.tags.join(' '), categoryName(note.category),
    citations.map((citation) => `${citation.title} ${authorsOf(citation)} ${citation.year}`).join(' '),
  ].join(' ').toLowerCase();
}

function visibleNotes() {
  const query = state.noteQuery.trim().toLowerCase();
  return state.notes
    .filter((note) => note.visibility !== 'unlisted')
    .filter((note) => state.noteCategory === 'all' || note.category === state.noteCategory)
    .filter((note) => !query || noteHaystack(note).includes(query))
    .sort((a, b) => timeOf(b.updatedAt || b.createdAt) - timeOf(a.updatedAt || a.createdAt) || collator.compare(a.title, b.title));
}

function renderNotes() {
  const notes = visibleNotes();
  noteCount.textContent = notes.length
    ? `${notes.length.toLocaleString('en-GB')} 篇筆記`
    : (state.notes.length ? '沒有符合條件的筆記' : '尚無筆記');
  notesEmpty.hidden = notes.length !== 0;
  notesGrid.innerHTML = notes.map((note) => {
    const summary = note.summary || plainExcerpt(note.body, 180);
    const category = categoryName(note.category);
    const tags = note.tags.slice(0, 3);
    const linked = note.citationIds.length;
    return `
      <a class="note-card" href="#note/${encodeURIComponent(note.slug || note.id)}">
        <div class="note-card-top">
          ${category ? `<span class="note-category">${escapeHtml(category)}</span>` : '<span></span>'}
          ${note.updatedAt || note.createdAt ? `<span class="note-date">${escapeHtml(formatDate(note.updatedAt || note.createdAt))}</span>` : ''}
        </div>
        <h3>${escapeHtml(note.title)}</h3>
        ${summary ? `<p class="note-summary">${escapeHtml(summary)}</p>` : ''}
        <div class="note-card-meta">
          ${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}
          ${linked ? `<span class="tag">citation ×${linked}</span>` : ''}
        </div>
      </a>`;
  }).join('');
}

/* ---------------- reader ---------------- */

function openNote(key) {
  const note = state.notes.find((item) => item.slug === key || item.id === key);
  if (!note) {
    showToast('找不到這篇筆記');
    location.hash = '#notes';
    return;
  }
  state.activeNote = note;
  state.view = 'notes';
  notesView.hidden = true;
  commentsView.hidden = true;
  reader.hidden = false;
  document.querySelectorAll('.view-tab').forEach((tab) => {
    const active = tab.dataset.view === 'notes';
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.main-nav [data-view-link]').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.viewLink === 'notes');
  });

  const category = categoryName(note.category);
  const date = formatDate(note.updatedAt || note.createdAt);
  const tags = note.tags;
  $('#reader-category').textContent = category || 'Note';
  $('#reader-title').textContent = note.title;
  $('#reader-meta').textContent = [date, tags.length ? tags.map((tag) => `#${tag}`).join(' ') : ''].filter(Boolean).join(' · ');
  $('#reader-tags').innerHTML = tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
  $('#reader-body').innerHTML = note.body.trim()
    ? renderMarkdown(note.body)
    : '<p class="empty">（此筆記尚無正文）</p>';

  const linked = note.citationIds.map((id) => state.citationMap.get(id)).filter(Boolean);
  const citationsNode = $('#reader-citations');
  if (linked.length) {
    citationsNode.hidden = false;
    citationsNode.innerHTML = `
      <h3>相關 citation</h3>
      <ul>${linked.map((citation) => `
        <li>
          <a href="${LIBRARY_URL}?id=${encodeURIComponent(citation.id)}" target="_blank" rel="noopener">${escapeHtml(citation.title)}</a>
          <span>${escapeHtml([authorsOf(citation), yearOf(citation)].filter(Boolean).join(' · '))}</span>
        </li>`).join('')}</ul>`;
  } else {
    citationsNode.hidden = true;
    citationsNode.innerHTML = '';
  }

  document.title = `${note.title} — ${SITE_TITLE}`;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function closeReader() {
  state.activeNote = null;
  reader.hidden = true;
  notesView.hidden = false;
  document.title = SITE_TITLE;
}

/* ---------------- comments ---------------- */

function matchesCommentQuery(comment, query) {
  if (!query) return true;
  const citation = comment.citation;
  return [
    comment.body, comment.author, citation.title, authorsOf(citation), yearOf(citation),
  ].join(' ').toLowerCase().includes(query);
}

function renderComments() {
  if (!state.citationsLoaded) return;
  const query = state.commentQuery.trim().toLowerCase();
  const groups = [];

  for (const citation of state.citations) {
    if (state.citationFilter && citation.id !== state.citationFilter) continue;
    if (!citation.comments.length) continue;
    const comments = citation.comments
      .filter((comment) => matchesCommentQuery({ ...comment, citation }, query))
      .sort((a, b) => timeOf(a.createdAt || a.updatedAt) - timeOf(b.createdAt || b.updatedAt));
    if (!comments.length) continue;
    if (query && !comments.length) continue;
    groups.push({ citation, comments });
  }

  groups.sort((a, b) => {
    const latest = (group) => Math.max(...group.comments.map((comment) => timeOf(comment.updatedAt || comment.createdAt)));
    return latest(b) - latest(a);
  });

  const totalComments = groups.reduce((sum, group) => sum + group.comments.length, 0);
  commentCount.textContent = groups.length
    ? `${groups.length.toLocaleString('en-GB')} 本書 · ${totalComments.toLocaleString('en-GB')} 條評論`
    : '沒有符合條件的評論';

  renderFilterBanner();
  commentsEmpty.hidden = groups.length !== 0;

  commentsList.innerHTML = groups.map(({ citation, comments }) => {
    const meta = [authorsOf(citation), yearOf(citation)].filter(Boolean).join(' · ');
    return `
      <section class="comment-group">
        <div class="comment-group-head">
          <div>
            <h3 class="comment-group-title">${escapeHtml(citation.title)}</h3>
            ${meta ? `<p class="comment-group-sub">${escapeHtml(meta)}</p>` : ''}
          </div>
          <a href="${LIBRARY_URL}?id=${encodeURIComponent(citation.id)}" target="_blank" rel="noopener">Library ↗</a>
        </div>
        ${comments.map((comment) => `
          <div class="comment">
            <p class="comment-meta">
              <span class="comment-author">${escapeHtml(comment.author || 'Wenxuan Xu')}</span>
              <span>${escapeHtml(formatDate(comment.updatedAt || comment.createdAt))}</span>
            </p>
            <div class="comment-body">${renderMarkdown(comment.body)}</div>
          </div>`).join('')}
      </section>`;
  }).join('');
}

function renderFilterBanner() {
  if (!state.citationFilter) {
    filterBanner.hidden = true;
    filterBanner.innerHTML = '';
    return;
  }
  const citation = state.citationMap.get(state.citationFilter);
  filterBanner.hidden = false;
  filterBanner.innerHTML = citation
    ? `<span>只顯示「<strong>${escapeHtml(citation.title)}</strong>」的評論。</span><button type="button" id="clear-filter">顯示全部評論</button>`
    : `<span>找不到 citation <strong>${escapeHtml(state.citationFilter)}</strong>。</span><button type="button" id="clear-filter">顯示全部評論</button>`;
  filterBanner.querySelector('#clear-filter').addEventListener('click', clearCitationFilter);
}

function clearCitationFilter() {
  state.citationFilter = '';
  const url = new URL(location.href);
  url.searchParams.delete('citation');
  history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  renderComments();
  renderStats();
}

/* ---------------- views & routing ---------------- */

function setView(view, { updateHash = false } = {}) {
  state.view = view;
  const showNotes = view === 'notes';
  if (showNotes) {
    if (!state.activeNote) {
      notesView.hidden = false;
      reader.hidden = true;
    }
    commentsView.hidden = true;
  } else {
    notesView.hidden = true;
    reader.hidden = true;
    commentsView.hidden = false;
    document.title = `Comments — ${SITE_TITLE}`;
  }
  document.querySelectorAll('.view-tab').forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.main-nav [data-view-link]').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.viewLink === view);
  });
  if (updateHash && location.hash !== `#${view}`) location.hash = view;
  if (showNotes && !state.activeNote) document.title = SITE_TITLE;
}

function handleHash() {
  const raw = location.hash.replace(/^#/, '');
  const hash = decodeURIComponent(raw);
  if (hash.startsWith('note/')) {
    closeReader();
    openNote(hash.slice(5));
    return;
  }
  if (hash === 'comments') {
    closeReader();
    setView('comments');
    return;
  }
  closeReader();
  setView('notes');
}

function bindEvents() {
  let noteTimer = 0;
  $('#note-search').addEventListener('input', (event) => {
    state.noteQuery = event.target.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(renderNotes, 120);
  });
  $('#note-category').addEventListener('change', (event) => {
    state.noteCategory = event.target.value;
    renderNotes();
  });

  let commentTimer = 0;
  $('#comment-search').addEventListener('input', (event) => {
    state.commentQuery = event.target.value;
    clearTimeout(commentTimer);
    commentTimer = setTimeout(renderComments, 120);
  });

  document.querySelectorAll('.view-tab').forEach((tab) => {
    tab.addEventListener('click', () => setView(tab.dataset.view, { updateHash: true }));
  });
  document.querySelectorAll('.main-nav [data-view-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      setView(link.dataset.viewLink, { updateHash: true });
    });
  });

  $('#note-back').addEventListener('click', (event) => {
    event.preventDefault();
    location.hash = '#notes';
  });

  document.querySelector('[data-theme-toggle]').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('wxn-theme', next); } catch (error) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#f5efe2' : '#0a0a0c');
  });

  window.addEventListener('hashchange', handleHash);
}

async function boot() {
  $('#footer-year').textContent = String(new Date().getFullYear());
  const theme = document.documentElement.getAttribute('data-theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f5efe2' : '#0a0a0c');

  bindEvents();

  const params = new URLSearchParams(location.search);
  state.citationFilter = params.get('citation') || '';

  await Promise.allSettled([loadNotes(), loadCitations()]);

  if (state.citationFilter) {
    setView('comments');
    if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#comments`);
    renderComments();
  } else {
    handleHash();
  }
}

boot();
