/*!

=========================================================
* Argon Dashboard React - v1.1.0
=========================================================

* Product Page: https://www.creative-tim.com/product/argon-dashboard-react
* Copyright 2019 Creative Tim (https://www.creative-tim.com)
* Licensed under MIT (https://github.com/creativetimofficial/argon-dashboard-react/blob/master/LICENSE.md)

* Coded by Creative Tim

=========================================================

* The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

*/
import React, {useEffect, useMemo, useRef, useState} from "react";
import {Link, useNavigate, useSearchParams} from "react-router-dom";
import ForceGraph from "react-force-graph-2d";
import {asset, graphUrl, indexUrl, loadFile, number, relationHelp} from "../data";

const directions = [
  ["all", "全部直接關係"],
  ["in", "A → 本公司"],
  ["out", "本公司 → B"],
  ["in-in", "C → A → 本公司"],
  ["in-out", "本公司 ← A → C"],
  ["out-in", "本公司 → B ← C"],
  ["out-out", "本公司 → B → C"]
];
const pageSize = 12;
const own = (record, key) => Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
let links;
async function readCompany(name, id) {
  if (!name || (id && !/^[0-9]{8}$/.test(id))) throw new Error("請從查詢結果選擇公司。");
  if (!links) links = loadFile(asset("lookup/links.json.gz")).catch(error => {
    links = null;
    throw error;
  });
  const {nodes, byName} = await links;
  const node = own(nodes, name);
  const cid = node ? node.id : id;
  let detail;
  if (cid) {
    detail = (await loadFile(asset("lookup/company-" + cid.slice(-2) + ".json")))[cid];
    if (!detail || detail.name !== name || (id && id !== cid)) {
      throw new Error("連結與目前資料不一致，請重新搜尋公司名稱或統編。");
    }
  } else if (!node) {
    throw new Error("查無這個節點，請重新搜尋。");
  }
  return {detail, nodes, byName, node: node || {in: [], out: []}};
}

export function buildPaths({nodes, node, byName}, name, mode) {
  const result = [];
  const [first, second] = mode.split("-");
  function edge(from, other, direction) {
    const [source, target] = direction === "in" ? [other, from] : [from, other];
    return {source, target, other, direction, byName: (own(byName, target) || []).includes(source)};
  }
  for (const side of first === "all" ? ["in", "out"] : [first]) {
    for (const mid of node[side]) {
      const head = edge(name, mid, side);
      if (!second) result.push([head]);
      else {
        for (const end of nodes[mid][second]) {
          if (end !== name) result.push([head, edge(mid, end, second)]);
        }
      }
    }
  }
  return result;
}

function Network({paths, name, visit, badges}) {
  const graph = useRef();
  const box = useRef();
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState(name);
  const data = useMemo(() => {
    const ids = new Set([name]), edges = new Map();
    for (const path of paths) {
      for (const {source, target, byName} of path) {
        ids.add(source);
        ids.add(target);
        edges.set(JSON.stringify([source, target]), {source, target, byName});
      }
    }
    return {nodes: Array.from(ids, id => ({id})), links: [...edges.values()]};
  }, [name, paths]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    graph.current.d3Force("charge").strength(-220);
    graph.current.d3Force("link").distance(95);
    return () => observer.disconnect();
  }, []);
  function fit() { graph.current?.zoomToFit(240, 55); }
  function zoom(ratio) { graph.current.zoom(graph.current.zoom() * ratio, 160); }
  return (
    <div className="network">
      <div className="tools">
        <span>點選節點可追查公司</span>
        <button onClick={() => zoom(1.4)} aria-label="放大">＋</button>
        <button onClick={() => zoom(0.7)} aria-label="縮小">−</button>
        <button onClick={fit}>置中</button>
      </div>
      <div ref={box} aria-hidden="true">
        <ForceGraph ref={graph} width={width} height={320} graphData={data}
          cooldownTicks={65} onEngineStop={fit} nodeLabel={() => ""}
          onNodeHover={node => setHover(node ? node.id : name)}
          onNodeClick={node => node.id !== name && visit(node.id)}
          linkColor={link => link.byName ? "#efbd74" : "#80dcd2"}
          linkLineDash={link => link.byName ? [4, 3] : null}
          linkWidth={1.25} linkDirectionalArrowLength={8} linkDirectionalArrowRelPos={0.62}
          nodeCanvasObject={(node, ctx, scale) => {
            const selected = node.id === name;
            const badge = badges.get(node.id);
            const radius = badges.size > 0 ? 11 / scale : (selected ? 7 : 5);
            ctx.fillStyle = selected ? "#fff" : "#87ecce";
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
            ctx.fill();
            ctx.textAlign = "center";
            ctx.textBaseline = badges.size > 0 ? "middle" : "top";
            ctx.font = "bold " + 12 / scale + "px sans-serif";
            ctx.fillStyle = "#fff";
            if (badges.size > 0) {
              ctx.fillStyle = "#103f3b";
              ctx.fillText(selected ? "主" : badge, node.x, node.y);
              return;
            }
            const words = Array.from(node.id);
            const label = words.length > 6 ? words.slice(0, 6).join("") + "…" : node.id;
            ctx.fillText(label, node.x, node.y + radius + 4 / scale);
          }}
          nodePointerAreaPaint={(node, color, ctx, scale) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(node.x, node.y, Math.max(8, 14 / scale), 0, 2 * Math.PI);
            ctx.fill();
          }}
        />
      </div>
      <div className="legend">{hover}<br/>
        {badges.size > 0 && "主為本公司，編號對照下方清單。"}
        實線為來源有統編，虛線為只靠名稱。</div>
    </div>
  );
}

function Connections({data, name, query}) {
  const [mode, setMode] = useState("all");
  const [offset, setOffset] = useState(0);
  const navigate = useNavigate();
  const paths = useMemo(() => buildPaths(data, name, mode), [data, name, mode]);
  const page = useMemo(() => paths.slice(offset, offset + pageSize), [paths, offset]);
  const badges = new Map();
  for (const path of page) {
    for (const {other} of path) {
      if (other !== name && !badges.has(other)) badges.set(other, badges.size + 1);
    }
  }
  if (badges.size < 5) badges.clear();
  const url = key => graphUrl(key, data.nodes[key].id, query);
  return (
    <section>
      <h2>法人關係</h2>
      <p>{relationHelp}</p>
      <label htmlFor="direction">追查方向</label>{" "}
      <select id="direction" value={mode} onChange={event => {
        setMode(event.target.value);
        setOffset(0);
      }}>
        {directions.map(([value, description]) =>
          <option key={value} value={value}>{description}</option>)}
      </select>
      <p className="hint" role="status">{paths.length ?
        "共 " + number(paths.length) + " 條路徑，圖與清單顯示第 " + (offset + 1) + " 至 " + (offset + page.length) + " 條。" :
        "本期資料未列出這個方向的關係，不能據此判定沒有投資。"}
        {mode.includes("-") && " 第二層排除回到本公司的路徑。"}</p>
      {page.length > 0 && <>
        <Network key={mode + offset} name={name} paths={page} badges={badges} visit={key => navigate(url(key))} />
        <h3>逐條核對</h3>
        <ol className="paths" start={offset + 1}>
          {page.map((path, index) =>
            <li key={index}>
              <span>本公司</span>
              {path.map(({other, direction, byName}, step) =>
                <React.Fragment key={step}>
                  <span className={byName ? "unverified" : "explicit"}>
                    {direction === "in" ? "←" : "→"} {byName ? "只靠名稱，待核對" : "來源有統編"}
                  </span>
                  <Link to={url(other)}>{badges.has(other) && <b className="badge">{badges.get(other)}</b>}{other} <small>{data.nodes[other].id || "無明細"}</small></Link>
                </React.Fragment>)}
            </li>)}
        </ol>
        {paths.length > pageSize && <nav className="pager" aria-label="關係分頁">
          <button disabled={!offset} onClick={() => setOffset(offset - pageSize)}>上一頁</button>
          <button disabled={offset + pageSize >= paths.length} onClick={() => setOffset(offset + pageSize)}>下一頁</button>
        </nav>}
      </>}
    </section>
  );
}

export default function Graph() {
  const [params] = useSearchParams();
  const name = params.get("name"), id = params.get("id"), query = params.get("q") || "";
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    readCompany(name, id).then(result => {
      if (active) setData(result);
    }).catch(err => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, [name, id, retry]);

  const detail = data?.detail;
  return (
    <>
      <Link className="back" to={indexUrl(query)}>← 回查詢結果</Link>
      {error && <div role="alert">{error} <button onClick={() => {setError(null); setRetry(n => n + 1);}}>重試</button></div>}
      {!data && !error && <p role="status">正在讀取關係與明細…</p>}
      {data && <>
        <article className="intro">
          <p className="eyebrow">{detail ? "統一編號　" + detail.id : "無對應明細"}</p>
          <h1>{name}</h1>
          {detail ? <p>資本總額（元）　<strong>{number(detail.資本總額)}</strong></p> :
            <p>此節點只在關係中出現，無法由本期資料確認完整登記內容。</p>}
          <p>指向本公司 {number(data.node.in.length)} 筆　·　本公司指向 {number(data.node.out.length)} 筆</p>
          {detail && <details>
            <summary>更多登記欄位</summary>
            <p>代表人　{detail.代表人姓名 || "本資料集未收錄"}</p>
            <p>所在地　{detail.公司所在地 || "本資料集未收錄"}</p>
          </details>}
        </article>
        <Connections data={data} name={name} query={query}/>
      </>}
    </>
  );
}
