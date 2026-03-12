# pulldash-mcp

mcp server for `pulldash.deno.deno.net`

## tools

- `list_prs` — list prs from pulldash with optional `filter` and `author`
- `force_sync` — trigger pulldash sync
- `ignore_pr` — ignore a pr by internal id
- `unignore_pr` — unignore a pr by internal id
- `get_counts` — get org/open/draft/ignored counts
- `get_authors` — get authors currently visible in the dashboard

## run

```bash
deno task dev
```

## test

```bash
deno task test
```

## notes

this wraps the public web app endpoints the ui already uses:

- `GET /?filter=...&author=...`
- `POST /api/sync`
- `POST /api/ignore`
- `DELETE /api/ignore`
