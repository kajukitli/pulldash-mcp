# pulldash-mcp

mcp server for <http://pulldash.deno.deno.net|pulldash>

## tools

- `list_prs` — list prs from pulldash with optional `filter` and `author`
- `force_sync` — trigger pulldash sync
- `ignore_pr` — ignore a pr by internal id
- `unignore_pr` — unignore a pr by internal id
- `get_counts` — get org/open/draft/ignored counts
- `get_authors` — get authors currently visible in the dashboard

## run

```bash
deno run -A src/server.ts
```

## notes

this wraps the public web app endpoints the ui already uses:

- `GET /?filter=...&author=...`
- `POST /api/sync`
- `POST /api/ignore`
- `DELETE /api/ignore`
