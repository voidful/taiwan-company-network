"""Look up a company and its registered corporate-representation links offline."""

import argparse
import json
from pathlib import Path

from prepare_web import fold, read


def search(data, query, limit=20):
    text = fold(query).strip()
    if not text or limit < 1:
        raise ValueError("請提供公司名稱或統編，筆數必須大於零")
    terms = text.split()
    alias = "22099131" if text in {"tsmc", "台積電"} else None
    graph = read(data, "graph")
    details = read(data, "company_details")
    details.update(read(data, "registration_details"))
    name_edges = read(data, "name_matches")
    exact, others = [], []
    total = 0
    for key, edges in graph.items():
        cid = details.get(key, {}).get("id")
        normalized = fold(key)
        priority = (cid == text or (alias and cid == alias) or text == normalized)
        if not priority and not all(term in normalized or (cid and term in cid) for term in terms):
            continue
        total += 1
        bucket = exact if priority else others
        if len(bucket) < limit:
            def describe(other, incoming):
                source, target = (other, key) if incoming else (key, other)
                by_name = source in name_edges.get(target, ())
                return {"name": other, "id": details.get(other, {}).get("id"),
                        "matchedBy": "name" if by_name else "id"}

            bucket.append({"name": key, "id": cid,
                           "in": [describe(k, True) for k in edges["in"]],
                           "out": [describe(k, False) for k in edges["out"]]})
    return {"query": query, "snapshot": read(data, "snapshot"), "total": total,
            "results": (exact + others)[:limit]}


def display(result):
    snapshot = result["snapshot"]
    dates = sorted({file["modified"][:10] for file in snapshot["files"]})
    counts = snapshot["counts"]
    print("來源檔最後修改日（UTC）", "、".join(dates))
    print(f"公司 {counts['companies']:,} 家，另有 {counts['noDetails']:,} 個節點無明細。")
    print("A → B 表示 B 的董監事列 A 為所代表法人，無法據此推斷持股或投資金額。")
    print(f"符合 {result['total']} 筆，顯示 {len(result['results'])} 筆。")
    for row in result["results"]:
        print(f"\n{row['name']}  {row['id'] or '無明細'}")
        for direction, arrow in (("in", "←"), ("out", "→")):
            print(f"  {direction} ({len(row[direction])})")
            for link in row[direction]:
                kind = "只靠名稱，待核對" if link["matchedBy"] == "name" else "來源有統編"
                print(f"    {arrow} {link['name']}  {link['id'] or '無明細'}  [{kind}]")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", help="公司名、簡稱（台積電／TSMC）或統編")
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--data", type=Path, default=Path(__file__).resolve().parent / "public/data")
    parser.add_argument("--json", action="store_true", help="emit a single JSON object")
    args = parser.parse_args()
    try:
        found = search(args.data, args.query, args.limit)
    except (OSError, ValueError, KeyError) as error:
        parser.error(str(error))
    if args.json:
        print(json.dumps(found, ensure_ascii=False))
    else:
        display(found)
