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
import React, {lazy, Suspense, useEffect, useState} from "react";
import {Link, Route, Routes, useLocation} from "react-router-dom";
import Directory from "../views/Index";
import {asset, loadFile, number, relationHelp} from "../data";

const Graph = lazy(() => import("../views/graph"));

function Layout() {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState(false);
  const {pathname, search} = useLocation();

  useEffect(() => {
    loadFile(asset("data/snapshot.json")).then(setSnapshot).catch(() => setError(true));
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);

  const dates = snapshot && [...new Set(snapshot.files.map(f => f.modified.slice(0, 10)))];
  const counts = snapshot && snapshot.counts;
  return (
    <>
      <header>
        <div className="wrap mast">
          <Link to="/index" className="brand">
            <svg viewBox="0 0 36 36" width="35" height="35" fill="currentColor" aria-hidden="true">
              <path d="M7 25 L16 7 L29 19 L7 25" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="7" cy="25" r="5" /><circle cx="16" cy="7" r="4"/><circle cx="29" cy="19" r="6"/>
            </svg>
            臺灣公司關係網
          </Link>
          <a href="https://findbiz.nat.gov.tw/" target="_blank" rel="noopener noreferrer">商工登記查詢 ↗</a>
        </div>
      </header>
      <main className="wrap">
        {error && <div role="alert">無法載入資料來源。請檢查連線及資料檔。 <button onClick={() => window.location.reload()}>重新載入</button></div>}
        {!error && !snapshot && <p role="status">正在讀取資料日期…</p>}
        {snapshot && <>
          <details className="provenance">
            <summary>來源檔更新 {dates.join("、")}（UTC）<span>資料範圍與限制</span></summary>
            <p>十份公司登記匯出檔的最後修改日，個別公司的變更日可能不同。收錄登記現況（缺少時採公司狀況）為核准設立，且有代表人、公司名稱和統編的 {number(counts.companies)} 家公司。</p>
            <p>另有 {number(counts.noDetails)} 個關係節點缺少對應明細。{number(counts.edges)} 條關係中，{number(counts.nameOnlyEdges)} 條只靠名稱，可能有同名或改名問題。{relationHelp}</p>
            <a href={asset("data/snapshot.json")}>查看各來源網址與檔案校驗碼（JSON）</a>
          </details>
          <Suspense fallback={<p role="status">載入關係圖…</p>}>
            <Routes>
              <Route path="/graph" element={<Graph key={search} />} />
              <Route path="*" element={<Directory counts={counts} />} />
            </Routes>
          </Suspense>
        </>}
      </main>
      <footer className="wrap">
        <span>資料依登記來源整理，關係請向當事公司核實。</span>
        <a href="https://github.com/voidful/taiwan-company-network">GitHub · 離線查詢</a>
      </footer>
    </>
  );
}

export default Layout;
