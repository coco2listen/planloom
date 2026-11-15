# Manifest and work file

## `docs/.project-index/manifest.json`

The manifest is maintenance state for the index. It is not a source of truth about requirements; the real files always win. The script writes it with sorted keys, two-space indentation, UTF-8 and no timestamps, so a run with no changes leaves it byte-identical.

```json
{
  "version": 1,
  "locale": "zh",
  "docs": {
    "docs/planning/Plan.md": {
      "sha256": "…",
      "type": "md",
      "title": "习惯打卡 App 迭代计划",
      "description": "六周 MVP 的里程碑、排期与风险。",
      "parsed": true,
      "index": "docs/planning/INDEX.md"
    }
  },
  "dirs": {
    "docs/planning": {
      "index": "docs/planning/INDEX.md",
      "title": "项目规划",
      "description": "迭代计划、功能规格与任务拆解。",
      "items": ["docs/planning/Plan.md", "docs/planning/Spec.md"]
    }
  }
}
```

### `docs` entries

| Field | Meaning |
| --- | --- |
| `sha256` | Content fingerprint. |
| `type` | One of `md`, `txt`, `rst`, `adoc`, `pdf`, `docx`, `xlsx`. |
| `title`, `description` | Shown in the index. |
| `parsed` | `false` means nobody could read the content, so the index shows the "not parsed" marker. |
| `index` | The index file that holds the document's primary entry. |

### `dirs` entries

Only directories that have their own `INDEX.md` get an entry. `items` holds the entry targets, either documents or child index files. A change in `items` puts the directory on scan's `review_dirs` list.

`locale` is detected once from the documents on the first run and reused afterwards. Valid values are `zh` and `en`.

## Work file (written by `scan`, read by `apply`)

By default the work file lives in the system temp directory, never inside the project. Pass `--work` to choose another path.

```json
{
  "root": "/abs/path/to/project",
  "locale": "zh",
  "docs": {
    "docs/design/today-design.md": {
      "status": "new",
      "sha256": "…",
      "type": "md",
      "parsed": true,
      "title": "今日计划页面设计",
      "description": ""
    }
  },
  "dirs": {
    "docs/design": {
      "status": "new",
      "index": "docs/design/INDEX.md",
      "items": ["…"],
      "title": "design",
      "description": ""
    }
  }
}
```

`status` is one of these values:

- `new`: the document or directory has no description yet.
- `changed` (documents only): the content changed since the last apply.
- `review` (directories only): the list of items changed since the last apply.
- `redescribe`: the entry was requested with `scan --redescribe`.

### What the agent fills in

- Fill `title` and `description`. Set `parsed` to `true` only after you have actually read an unparsed file with your own tools.
- Leave `status`, `sha256`, `type`, `index` and `items` alone. `apply` uses `sha256` to reject descriptions written against an older version of the file.

### How `apply` resolves each document

1. A non-empty description in the work file is used.
2. Otherwise the description stored in the manifest is reused. For a moved document, the description stored under its old path is carried over.
3. Otherwise, if the document is unparsed, it is registered with the "not parsed" marker.
4. Otherwise `apply` stops and reports the missing descriptions.
