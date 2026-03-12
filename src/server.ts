import { type Filter, parseAuthors, parseCounts, parseLastSyncedAt, parsePRs } from "./pulldash.ts";

const BASE_URL = "http://pulldash.deno.deno.net";

async function fetchHtml(path = "/") {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`fetch failed: ${res.status} ${res.statusText}`);
  return await res.text();
}

async function getDashboardData(filter: Filter = "org", author?: string) {
  const params = new URLSearchParams();
  if (filter !== "org") params.set("filter", filter);
  if (author) params.set("author", author);
  const qs = params.toString();
  const html = await fetchHtml(qs ? `/?${qs}` : "/");
  const prs = parsePRs(html);
  return {
    counts: parseCounts(html),
    prs,
    authors: parseAuthors(prs),
    lastSyncedAt: parseLastSyncedAt(html),
  };
}

async function forceSync() {
  const res = await fetch(`${BASE_URL}/api/sync`, { method: "POST" });
  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text };
}

async function setIgnored(id: number, ignored: boolean) {
  const res = await fetch(`${BASE_URL}/api/ignore`, {
    method: ignored ? "POST" : "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text };
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET" && url.pathname === "/health") {
    return json({ ok: true });
  }

  if (req.method === "POST" && url.pathname === "/mcp") {
    const body = await req.json().catch(() => null) as {
      tool?: string;
      input?: Record<string, unknown>;
    } | null;
    if (!body?.tool) return json({ error: "missing tool" }, 400);

    try {
      switch (body.tool) {
        case "list_prs": {
          const filter = (body.input?.filter as Filter | undefined) ?? "org";
          const author = body.input?.author as string | undefined;
          return json(await getDashboardData(filter, author));
        }
        case "get_counts": {
          const data = await getDashboardData("org");
          return json(data.counts);
        }
        case "get_authors": {
          const filter = (body.input?.filter as Filter | undefined) ?? "org";
          const data = await getDashboardData(filter);
          return json(data.authors);
        }
        case "force_sync":
          return json(await forceSync());
        case "ignore_pr":
          return json(await setIgnored(Number(body.input?.id), true));
        case "unignore_pr":
          return json(await setIgnored(Number(body.input?.id), false));
        default:
          return json({ error: `unknown tool: ${body.tool}` }, 404);
      }
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : String(err) }, 500);
    }
  }

  if (req.method === "GET" && url.pathname === "/") {
    return json({
      name: "pulldash-mcp",
      tools: ["list_prs", "get_counts", "get_authors", "force_sync", "ignore_pr", "unignore_pr"],
      mcp_endpoint: "/mcp",
    });
  }

  return json({ error: "not found" }, 404);
});
