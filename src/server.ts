import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type Filter = "org" | "open" | "draft" | "ignored";

const BASE_URL = "http://pulldash.deno.deno.net";

type PR = {
  id: number;
  number: number;
  url: string;
  title: string;
  author: string;
  authorAvatar?: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  reviewsCount: number;
  createdAt: string;
  priorityScore: number;
  draft: boolean;
  ignored: boolean;
  isTeamMember: boolean;
  labels: string[];
};

type DashboardData = {
  counts: { org: number; all: number; draft: number; ignored: number };
  prs: PR[];
  authors: { author: string; avatar?: string }[];
  lastSyncedAt?: string;
};

async function fetchHtml(path = "/") {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`fetch failed: ${res.status} ${res.statusText}`);
  return await res.text();
}

function decodeHtml(s: string) {
  return s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
}

function parseCounts(html: string) {
  const m = html.match(/Org Only<span[^>]*>(\d+)<\/span>[\s\S]*?All Open<span[^>]*>(\d+)<\/span>[\s\S]*?Drafts<span[^>]*>(\d+)<\/span>[\s\S]*?Ignored<span[^>]*>(\d+)<\/span>/);
  if (!m) throw new Error("failed to parse counts");
  return { org: Number(m[1]), all: Number(m[2]), draft: Number(m[3]), ignored: Number(m[4]) };
}

function parseLastSyncedAt(html: string) {
  const m = html.match(/<span class="text-xs text-gray-400 dark:text-gray-500">([^<]+)<\/span><button[^>]*>Force Sync<\/button>/);
  return m?.[1];
}

function parsePRs(html: string): PR[] {
  const blocks = html.match(/<div class="rounded-lg border p-4 hover:shadow-md transition-shadow[\s\S]*?<\/button><\/div><\/div><\/div>/g) ?? [];
  return blocks.map((block) => {
    const idMatch = block.match(/fetch\("\/api\/ignore"[\s\S]*?body:JSON\.stringify\(\{id:e\.id\}\)/);
    const hrefs = [...block.matchAll(/href="([^"]*\/pull\/(\d+))"/g)];
    const prUrl = hrefs[0]?.[1] ?? "";
    const number = Number(hrefs[0]?.[2] ?? 0);
    const title = decodeHtml(block.match(/class="font-medium text-gray-900 truncate block[^"]*">([^<]+)</)?.[1] ?? "");
    const author = decodeHtml(block.match(/<div class="flex items-center gap-1">(?:<img[^>]+>)?<span>([^<]+)<\/span>/)?.[1] ?? "");
    const authorAvatar = block.match(/<img src="([^"]+)" alt="[^"]+" class="w-4 h-4 rounded-full"/)?.[1];
    const score = Number(block.match(/title="Priority: (\d+)"/)?.[1] ?? 0);
    const draft = block.includes(">Draft<");
    const ignored = block.includes('title="Restore this PR"');
    const isTeamMember = !block.includes("bg-amber-50 border-amber-200");
    const stats = block.match(/text-green-600[^>]*>\+(\d+)[\s\S]*?text-red-600[^>]*>-(\d+)[\s\S]*?<span>(\d+) files<\/span>[\s\S]*?<span>(\d+) (?:review|reviews)<\/span>[\s\S]*?<span>([^<]+)<\/span>/);
    const labels = [...block.matchAll(/<span class="text-xs px-1\.5 py-0\.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">([^<]+)<\/span>/g)].map((m) => decodeHtml(m[1]));

    return {
      id: Number(idMatch ? /id:e\.id/.test(idMatch[0]) : 0),
      number,
      url: prUrl,
      title,
      author,
      authorAvatar,
      additions: Number(stats?.[1] ?? 0),
      deletions: Number(stats?.[2] ?? 0),
      changedFiles: Number(stats?.[3] ?? 0),
      reviewsCount: Number(stats?.[4] ?? 0),
      createdAt: stats?.[5] ?? "",
      priorityScore: score,
      draft,
      ignored,
      isTeamMember,
      labels,
    };
  });
}

function parseAuthors(prs: PR[]) {
  const seen = new Map<string, { author: string; avatar?: string }>();
  for (const pr of prs) {
    if (!seen.has(pr.author)) seen.set(pr.author, { author: pr.author, avatar: pr.authorAvatar });
  }
  return [...seen.values()].sort((a, b) => a.author.localeCompare(b.author));
}

async function getDashboardData(filter: Filter = "org", author?: string): Promise<DashboardData> {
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

serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET" && url.pathname === "/health") {
    return json({ ok: true });
  }

  if (req.method === "POST" && url.pathname === "/mcp") {
    const body = await req.json().catch(() => null) as { tool?: string; input?: Record<string, unknown> } | null;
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
