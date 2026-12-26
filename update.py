"""Rebuild the company graph from the ten company-register exports."""

import argparse
from collections import Counter, defaultdict
from email.utils import parsedate_to_datetime
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen


BASE = "https://ronnywang-twcompany.s3.ap-northeast-1.amazonaws.com/files/"
FILES = [f"{digit}0000000.json.gz" for digit in range(10)]


def fetch(folder):
    for name in FILES:
        dest = folder / name
        with urlopen(BASE + name, timeout=90) as response:
            if response.status != 200:
                raise RuntimeError(f"{name}: expected a complete file")
            modified = parsedate_to_datetime(response.headers["Last-Modified"])
            digest = hashlib.sha256()
            with dest.open("xb") as out:
                for chunk in iter(lambda: response.read(1024 * 1024), b""):
                    digest.update(chunk)
                    out.write(chunk)
        meta = dict(name=name, source=BASE + name, modified=modified.isoformat(),
                    size=dest.stat().st_size, sha256=digest.hexdigest())
        (folder / (name + ".info")).write_text(json.dumps(meta), encoding="utf-8")
        print("Fetched", name, meta["size"], modified, flush=True)


def source_rows(folder):
    for name in FILES:
        with gzip.open(folder / name, "rb") as f:
            for line in f:
                yield json.loads(line.split(b",", 1)[1])


def company_id(raw):
    value = str(raw).strip()
    if value.isascii() and value.isdigit() and len(value) <= 8 and int(value):
        return value.zfill(8)
    return None


def normalize_capital(raw):
    digits = str(raw or "").replace(",", "").strip()
    return int(digits) if digits.isdigit() else None


def build_snapshot(rows):
    """Keep IDs distinct even if two companies share a registered name."""
    details, registrations = {}, {}
    names = {}
    counts = Counter()
    directors = []
    stats = Counter()
    for row in rows:
        stats["sourceRows"] += 1
        status = row.get("登記現況") or row.get("公司狀況")
        if status != "核准設立" or not row.get("代表人姓名"):
            continue
        cid = company_id(row.get("id"))
        name = (row.get("公司名稱") or "").strip()
        if not name or not cid:
            stats["missingCompanyKey"] += 1
            continue
        if cid in names:
            raise ValueError(f"duplicate company ID {cid}")
        counts[name] += 1
        names[cid] = name
        item = {"id": cid, "資本總額": normalize_capital(row.get("資本總額(元)"))}
        if row.get("公司狀況") == "核准設立":
            # Preserve the original fields for the original population.
            item.update({"代表人姓名": row.get("代表人姓名"), "公司所在地": row.get("公司所在地")})
            details[cid] = item
        else:
            # Added coverage needs only the company identifier and capital.
            registrations[cid] = item
        for director in row.get("董監事名單") or []:
            value = director.get("所代表法人")
            if not value:
                continue
            if not isinstance(value, list) or len(value) != 2:
                raise ValueError(f"unexpected represented-entity format for {cid}")
            ident, label = value
            directors.append((cid, company_id(ident), str(label or "").strip()))

    keys = {cid: name if counts[name] == 1 else f"{name}〔{cid}〕" for cid, name in names.items()}
    if len(set(keys.values())) != len(keys):
        raise ValueError("ambiguous company keys")
    stats["duplicateNameRows"] = len(keys) - len(counts)
    graph = {key: {"in": [], "out": []} for key in keys.values()}
    matches = defaultdict(list)
    seen = set()
    for target_id, source_id, label in directors:
        target = keys[target_id]
        if source_id in keys:
            source = keys[source_id]
        elif source_id:
            # A different ID must not be merged into a same-named company.
            source = f"{label or '未提供名稱'}〔{source_id}〕"
        elif label:
            source = label
        else:
            stats["missingEntityKey"] += 1
            continue
        pair = (source, target)
        if pair in seen:
            if source_id and source in matches.get(target, ()):
                matches[target].remove(source)
            continue
        seen.add(pair)
        if not source_id:
            matches[target].append(source)
        if source not in graph:
            graph[source] = {"in": [], "out": []}
        graph[source]["out"].append(target)
        graph[target]["in"].append(source)
    stats.update(companies=len(keys), nodes=len(graph), edges=len(seen),
                 nameOnlyEdges=sum(map(len, matches.values())),
                 noDetails=len(graph) - len(keys), addedByStatus=len(registrations))
    return {
        "graph": graph,
        "company_details": {keys[k]: v for k, v in details.items()},
        "registration_details": {keys[k]: v for k, v in registrations.items()},
        "name_matches": {k: v for k, v in matches.items() if v},
        "snapshot": {"counts": dict(stats)},
    }


def rebuild(folder, output):
    files = []
    for name in FILES:
        meta = json.loads((folder / (name + ".info")).read_text(encoding="utf-8"))
        source = folder / name
        with source.open("rb") as file:
            digest = hashlib.file_digest(file, "sha256").hexdigest()
        if meta["name"] != name or meta["sha256"] != digest:
            raise ValueError(f"{name}: file checksum mismatch")
        files.append(meta)
    data = build_snapshot(source_rows(folder))
    if not data["company_details"] or not data["registration_details"]:
        raise ValueError("empty company population, check the source format")
    data["snapshot"]["files"] = files
    print(data["snapshot"]["counts"], flush=True)
    output.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=output) as temp:
        for key, value in data.items():
            path = Path(temp) / (key + ".json")
            with path.open("w", encoding="utf-8") as out:
                json.dump(value, out, ensure_ascii=False, separators=(",", ":"))
            if path.stat().st_size >= 100 * 1024**2:
                raise ValueError(f"{key}: split the file before committing")
        for path in Path(temp).iterdir():
            path.replace(output / path.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="reuse downloaded files with their .info manifests")
    parser.add_argument("--output", type=Path, default=Path("public/data"))
    args = parser.parse_args()
    if args.source_dir:
        rebuild(args.source_dir, args.output)
    else:
        with TemporaryDirectory() as temp:
            fetch(Path(temp))
            rebuild(Path(temp), args.output)
