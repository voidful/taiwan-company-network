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
import React, {useEffect, useRef, useState} from "react";
import {Link, useSearchParams} from "react-router-dom";
import {asset, fold, graphUrl, loadFile, number, relationHelp, shortcut} from "../data";

export default function Directory({counts}) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const input = useRef();
  const worker = useRef();
  const generation = useRef(0);
  const [limit, setLimit] = useState(20);
  const [response, setResponse] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => () => {
    if (worker.current) worker.current.terminate();
  }, []);

  useEffect(() => {
    const token = ++generation.current;
    const text = fold(query);
    let active = true;
    const complete = value => {
      if (active) setResponse({...value, token});
    };
    const search = async () => {
      try {
        if (!text && limit === 20) {
          const rows = await loadFile(asset("lookup/preview.json"));
          return complete({rows, total: counts.nodes});
        }
        if (/^[0-9]{8}$/.test(text)) {
          const shard = await loadFile(asset("lookup/company-" + text.slice(-2) + ".json"));
          const company = shard[text];
          if (company) return complete({
            rows: [[company.name, text, company.incoming, company.outgoing]], total: 1
          });
        }
        if (!active) return;
        if (!worker.current) worker.current = new Worker(new URL("../search.worker.js", import.meta.url));
        worker.current.onmessage = ({data}) => {
          if (data.token === token) complete(data);
        };
        worker.current.onerror = () => {
          worker.current.terminate();
          worker.current = null;
          complete({error: "無法啟動搜尋，請重新整理網頁。"});
        };
        worker.current.postMessage({token, url: asset("lookup/directory.tsv.gz"), query: text, limit});
      } catch (error) {
        complete({error: error.message});
      }
    };
    const timer = window.setTimeout(search, text ? 180 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, limit, retry, counts.nodes]);

  function change(value) {
    setLimit(20);
    setResponse(null);
    if (query === value) setRetry(n => n + 1);
    else setParams(value ? {q: value} : {}, {replace: true});
  }

  const text = fold(query);
  const total = !text ? counts.nodes : response && response.total;
  return (
    <>
      <section className="intro">
        <p className="eyebrow">公司登記資料　／　董監事代表法人</p>
        <h1>查公司，讀懂法人關係</h1>
        <p>收錄 <strong>{number(counts.companies)}</strong> 家公司與 <strong>{number(counts.edges)}</strong> 條關係。</p>
        <form role="search" onSubmit={e => {e.preventDefault(); change(query.trim());}}>
          <label htmlFor="lookup">公司名稱或統一編號</label>
          <div className="search">
            <input id="lookup" type="search" value={query} ref={input} placeholder="例如 台積電"
              autoComplete="off" onChange={e => change(e.target.value)} />
            <button className="primary">查詢</button>
          </div>
        </form>
        <div className="examples">
          {query && <button onClick={() => {change(""); input.current.focus();}}>清除查詢</button>}
          <span>試試</span>
          {["台積電", "83196705", "00000016"].map(v =>
            <button key={v} type="button" onClick={() => change(v)}>{v}</button>)}
        </div>
      </section>
      <section className="results" aria-labelledby="found">
        <h2 id="found" role="status">
          {!response ? "查詢中…" : response.error ? "暫時無法查詢" :
            text ? "找到 " + number(total) + " 筆" : "依關係數排序"}
        </h2>
        {!response && text && <p>首次以名稱搜尋會下載約 10 MB 索引，之後可在本頁重複查詢。</p>}
        {response && response.error && <div role="alert">{response.error} <button onClick={() => setRetry(n => n + 1)}>重試</button></div>}
        {response && response.rows && <>
          {shortcut(query) && <p>簡稱對應統編 22099131，其他含相同文字的名稱會分開列出。</p>}
          {!response.rows.length ? <p className="notice">查無符合的名稱或統編。請試試較短的公司名稱，或確認統編前面的 0。</p> :
            <>
              <p className="hint">{relationHelp}</p>
              <ul className="rows">
                {response.rows.map(([name, id, incoming, outgoing]) =>
                  <li key={name}>
                    <Link className="row" to={graphUrl(name, id, query)}>
                      <div>
                        <strong>{name}</strong>
                        <span className="identifier">{id ? "統編 " + id : "無對應明細"}
                          {id && id === shortcut(query) && <b>簡稱命中</b>}
                        </span>
                      </div>
                      <div className="numbers">
                        <span>指向本公司 <b>{number(incoming)}</b></span>
                        <span>本公司指向 <b>{number(outgoing)}</b></span>
                      </div>
                      <span className="arrow" aria-hidden="true">›</span>
                    </Link>
                  </li>)}
              </ul>
              {total > response.rows.length &&
                <button className="more" onClick={() => setLimit(n => n + 20)}>再看 {Math.min(20, total - response.rows.length)} 筆</button>}
            </>}
        </>}
      </section>
    </>
  );
}
