export type Filter = "org" | "open" | "draft" | "ignored";

export type PR = {
  id: number | null;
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

export type DashboardData = {
  counts: { org: number; all: number; draft: number; ignored: number };
  prs: PR[];
  authors: { author: string; avatar?: string }[];
  lastSyncedAt?: string;
};

export function decodeHtml(s: string) {
  return s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
}

export function parseCounts(html: string) {
  const m = html.match(
    /Org Only<span[^>]*>(\d+)<\/span>[\s\S]*?All Open<span[^>]*>(\d+)<\/span>[\s\S]*?Drafts<span[^>]*>(\d+)<\/span>[\s\S]*?Ignored<span[^>]*>(\d+)<\/span>/,
  );
  if (!m) throw new Error("failed to parse counts");
  return { org: Number(m[1]), all: Number(m[2]), draft: Number(m[3]), ignored: Number(m[4]) };
}

export function parseLastSyncedAt(html: string) {
  const m = html.match(
    /<span class="text-xs text-gray-400 dark:text-gray-500">([^<]+)<\/span><button[^>]*>Force Sync<\/button>/,
  );
  return m?.[1];
}

export function parsePRs(html: string): PR[] {
  const blocks = html.match(
    /<div class="rounded-lg border p-4 hover:shadow-md transition-shadow[\s\S]*?<\/button><\/div><\/div><\/div>/g,
  ) ?? [];
  return blocks.map((block) => {
    const hrefs = [...block.matchAll(/href="([^"]*\/pull\/(\d+))"/g)];
    const prUrl = hrefs[0]?.[1] ?? "";
    const number = Number(hrefs[0]?.[2] ?? 0);
    const title = decodeHtml(
      block.match(/class="font-medium text-gray-900 truncate block[^"]*">([^<]+)</)?.[1] ?? "",
    );
    const author = decodeHtml(
      block.match(/<div class="flex items-center gap-1">(?:<img[^>]+>)?<span>([^<]+)<\/span>/)
        ?.[1] ?? "",
    );
    const authorAvatar = block.match(/<img src="([^"]+)" alt="[^"]+" class="w-4 h-4 rounded-full"/)
      ?.[1];
    const score = Number(block.match(/title="Priority: (\d+)"/)?.[1] ?? 0);
    const draft = block.includes(">Draft<");
    const ignored = block.includes('title="Restore this PR"');
    const isTeamMember = !block.includes("bg-amber-50 border-amber-200");
    const stats = block.match(
      /text-green-600[^>]*>\+(\d+)[\s\S]*?text-red-600[^>]*>-(\d+)[\s\S]*?<span>(\d+) files<\/span>[\s\S]*?<span>(\d+) (?:review|reviews)<\/span>[\s\S]*?<span>([^<]+)<\/span>/,
    );
    const labels = [
      ...block.matchAll(
        /<span class="text-xs px-1\.5 py-0\.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">([^<]+)<\/span>/g,
      ),
    ].map((m) => decodeHtml(m[1]));

    return {
      id: null,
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

export function parseAuthors(prs: PR[]) {
  const seen = new Map<string, { author: string; avatar?: string }>();
  for (const pr of prs) {
    if (!seen.has(pr.author)) seen.set(pr.author, { author: pr.author, avatar: pr.authorAvatar });
  }
  return [...seen.values()].sort((a, b) => a.author.localeCompare(b.author));
}
