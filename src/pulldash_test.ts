import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseAuthors, parseCounts, parseLastSyncedAt, parsePRs } from "./pulldash.ts";

const sampleHtml = `
<div>
  <button type="button">Org Only<span class="ml-1.5 text-xs text-gray-400 dark:text-gray-500">75</span></button>
  <button type="button">All Open<span class="ml-1.5 text-xs text-gray-400 dark:text-gray-500">133</span></button>
  <button type="button">Drafts<span class="ml-1.5 text-xs text-gray-400 dark:text-gray-500">36</span></button>
  <button type="button">Ignored<span class="ml-1.5 text-xs text-gray-400 dark:text-gray-500">10</span></button>
  <span class="text-xs text-gray-400 dark:text-gray-500">3/12/2026, 5:20:41 AM</span><button type="button">Force Sync</button>
  <div class="rounded-lg border p-4 hover:shadow-md transition-shadow bg-white border-gray-200 dark:bg-gray-900 dark:border-gray-800"><div class="flex items-start gap-3"><div class="flex flex-col items-center gap-1 pt-1"><div class="w-3 h-3 rounded-full bg-red-500" title="Priority: 91"></div></div><div class="flex-1 min-w-0"><div class="flex items-center gap-2 mb-1"><a href="https://github.com/denoland/deno/pull/32597" target="_blank" rel="noopener noreferrer" class="text-sm text-gray-500 font-mono hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400">#32597</a><span class="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300">XS</span></div><a href="https://github.com/denoland/deno/pull/32597" target="_blank" rel="noopener noreferrer" class="font-medium text-gray-900 truncate block hover:text-blue-600 dark:text-gray-100 dark:hover:text-blue-400">fix(ext/fetch): preserve user-provided Content-Length for stream bodies</a><div class="flex items-center gap-3 mt-2 text-sm text-gray-500 dark:text-gray-400"><div class="flex items-center gap-1"><img src="https://avatars.githubusercontent.com/u/123?v=4" alt="bartlomieju" class="w-4 h-4 rounded-full"><span>bartlomieju</span></div><span><span class="text-green-600 dark:text-green-400">+42</span> <span class="text-red-600 dark:text-red-400">-1</span></span><span>2 files</span><span>0 reviews</span><span>2 days ago</span></div><div class="flex gap-1 mt-2 flex-wrap"><span class="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">fetch</span></div></div><button type="button" title="Ignore this PR"></button></div></div></div>
</div>`;

Deno.test("parseCounts works", () => {
  assertEquals(parseCounts(sampleHtml), { org: 75, all: 133, draft: 36, ignored: 10 });
});

Deno.test("parseLastSyncedAt works", () => {
  assertEquals(parseLastSyncedAt(sampleHtml), "3/12/2026, 5:20:41 AM");
});

Deno.test("parsePRs works", () => {
  const prs = parsePRs(sampleHtml);
  assertEquals(prs.length, 1);
  assertEquals(prs[0].number, 32597);
  assertEquals(prs[0].priorityScore, 91);
  assertEquals(prs[0].author, "bartlomieju");
  assertEquals(prs[0].labels, ["fetch"]);
  assertEquals(prs[0].id, null);
});

Deno.test("parseAuthors dedupes authors", () => {
  const prs = parsePRs(sampleHtml);
  const authors = parseAuthors([...prs, { ...prs[0], number: 1 }]);
  assertEquals(authors, [{
    author: "bartlomieju",
    avatar: "https://avatars.githubusercontent.com/u/123?v=4",
  }]);
});

Deno.test("parseCounts throws on bad html", () => {
  assertThrows(() => parseCounts("<html></html>"), Error, "failed to parse counts");
});
