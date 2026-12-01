# Wenxuan Xu's Notes

The public notebook at <https://notes.wenxuanxu.uk/>.

The site publishes two kinds of writing:

- **Notes** — independent reading notes and research notes stored in this
  repository (`data/notes.json`).
- **Comments** — short marginalia attached to citations. Comments live inside
  each citation in the Library repository and are never rendered on
  <https://library.wenxuanxu.uk/>. This site reads them from
  `BnKnLibrary/data/citations.json` at runtime.

## Data

`data/notes.json` is written by [Control](https://control.wenxuanxu.uk/) and is
the only data this repository owns:

```json
{
  "version": 1,
  "updated": "2026-12-01",
  "categories": [
    { "id": "reading", "name": "閱讀札記", "description": "", "order": 1 }
  ],
  "notes": [
    {
      "id": "note-…",
      "title": "…",
      "slug": "…",
      "summary": "…",
      "body": "Markdown…",
      "category": "reading",
      "tags": ["…"],
      "citationIds": ["cite-shelf-01-book-001"],
      "visibility": "public",
      "createdAt": "…",
      "updatedAt": "…"
    }
  ]
}
```

`visibility: "unlisted"` keeps a note reachable by its direct link but out of
the lists and search results. Comment bodies come from
`citations[].comments[]` in the Library repository:

```json
{ "id": "cmt-…", "author": "Wenxuan Xu", "body": "…", "createdAt": "…", "updatedAt": "…" }
```

The page escapes all HTML and only allows `http(s)`, `mailto`, root-relative and
hash links in Markdown.

## Links

- Notes: `https://notes.wenxuanxu.uk/#note/<slug>`
- Comments filtered to one citation: `https://notes.wenxuanxu.uk/?citation=<citation-id>#comments`

## Deployment

1. Create the GitHub repository `WenxuanXu-source/BnKnNotes`.
2. Push this folder to `main`.
3. In **Settings → Pages**, set the source to **GitHub Actions**.
4. Add the custom domain `notes.wenxuanxu.uk`; the `CNAME` file already
   contains it.
5. `.github/workflows/pages.yml` publishes the repository root.

Control needs a fine-grained token with `Contents: Read and write` on
`BnKnNotes` (for notes) and on `BnKnLibrary` (for comments).

## Structure

```text
index.html                 notes, comments and reader
assets/css/notes.css       shared palette, plaque, notebook and marginalia styles
assets/js/notes.js         data loading, routing, comments grouping
assets/js/markdown.js      small escaped Markdown renderer
assets/favicon/            brand icon copied from www.wenxuanxu.uk
data/notes.json            canonical note store
```
