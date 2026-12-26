/* global DecompressionStream */
export const asset = path => new URL(path, document.baseURI).href;

export async function loadFile(url, asText = false) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("讀取資料失敗，請檢查連線後重試。");
  if (!url.endsWith(".gz")) return response.json();
  const bytes = new Uint8Array(await response.arrayBuffer());
  let decoded;
  if (bytes[0] === 31 && bytes[1] === 139) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("瀏覽器不支援解壓縮，請更新瀏覽器或使用離線查詢工具。");
    }
    decoded = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
  } else {
    decoded = new Response(bytes);
  }
  return asText ? decoded.text() : decoded.json();
}

export const number = n => n == null ? "未提供" : n.toLocaleString("zh-TW");
export const fold = text => text.trim().normalize("NFKC").toLowerCase().replace(/臺/g, "台");
export const shortcut = text => ["tsmc", "台積電"].includes(fold(text)) ? "22099131" : null;
export const graphUrl = (name, id, q) =>
  "/graph?" + new URLSearchParams({name, id: id || "", q}).toString();
export const indexUrl = q => q ? "/index?" + new URLSearchParams({q}) : "/index";
export const relationHelp = "A → B 表示 B 的董監事列 A 為所代表法人，無法據此推斷持股比例或投資金額。";

export function findRows(data, query, limit) {
  const q = fold(query);
  const alias = shortcut(query);
  const terms = q.split(/\s+/);
  const needle = terms.reduce((a, b) => a.length > b.length ? a : b);
  const exact = [], partial = [];
  let total = 0, offset = 0;
  while (offset < data.length) {
    const match = data.indexOf(needle, offset);
    if (match === -1) break;
    const start = data.lastIndexOf("\n", match - 1) + 1;
    const end = data.indexOf("\n", match);
    if (end === -1) throw new Error("索引不完整，請重新載入。");
    offset = end + 1;
    const [name, id, incoming, outgoing, alternate] = data.slice(start, end).split("\t");
    const normalized = alternate || name;
    if (!terms.every(term => normalized.includes(term) || id.includes(term))) continue;
    total += 1;
    const bucket = q && (q === normalized || q === id) ? exact : partial;
    if (bucket.length < limit) bucket.push([name, id || null, +incoming, +outgoing]);
    if (!q && total >= limit) break;
  }
  if (alias) {
    const first = findRows(data, alias, 1).rows[0];
    if (first && first[1] === alias) {
      exact.unshift(first);
      total += 1;
    }
  }
  return {rows: exact.concat(partial).slice(0, limit), total};
}
