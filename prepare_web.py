"""Create a compact searchable directory and load company details on demand."""

import gzip
import json
from pathlib import Path
import unicodedata


def read(folder, name):
    return json.loads((folder / (name + ".json")).read_bytes())


def write(folder, name, obj, compress=False):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if compress:
        (folder / (name + ".json.gz")).write_bytes(gzip.compress(raw, compresslevel=5, mtime=0))
    else:
        (folder / (name + ".json")).write_bytes(raw)


def fold(text):
    return unicodedata.normalize("NFKC", text).lower().replace("臺", "台")


def create_index(data, dest):
    dest.mkdir(parents=True, exist_ok=True)
    graph = read(data, "graph")
    connections = {k: v for k, v in graph.items() if v["in"] or v["out"]}
    ranked = sorted(connections, key=lambda k: -len(connections[k]["out"]) - len(connections[k]["in"]))
    ranked.extend(k for k in graph if k not in connections)
    del graph
    ids = {}
    shards = [{} for _ in range(100)]
    for source in ("company_details", "registration_details"):
        for name, item in read(data, source).items():
            cid = item["id"]
            ids[name] = cid
            edges = connections.get(name, {})
            item.update(name=name, incoming=len(edges.get("in", ())), outgoing=len(edges.get("out", ())))
            shards[int(cid[-2:])][cid] = item
            if edges:
                edges["id"] = cid
    for index, shard in enumerate(shards):
        write(dest, f"company-{index:02d}", shard)
    del shards, shard
    write(dest, "links", {"nodes": connections, "byName": read(data, "name_matches")}, True)
    preview = []
    # Scan one UTF-8 text buffer in a worker instead of retaining 900k JS objects.
    with gzip.GzipFile(dest / "directory.tsv.gz", "wb", compresslevel=5, mtime=0) as out:
        for name in ranked:
            normalized = fold(name)
            if any(char in name + normalized for char in "\t\r\n"):
                raise ValueError("unexpected tab or line break in company name")
            cid = ids.get(name)
            edges = connections.get(name, {})
            incoming, outgoing = len(edges.get("in", ())), len(edges.get("out", ()))
            if len(preview) < 20:
                preview.append([name, cid, incoming, outgoing])
            alternate = "" if name == normalized else normalized
            out.write(f"{name}\t{cid or ''}\t{incoming}\t{outgoing}\t{alternate}\n".encode("utf-8"))
    write(dest, "preview", preview)
    print(f"Indexed {len(ranked):,} names and {len(connections):,} connected nodes.")


if __name__ == "__main__":
    public = Path(__file__).resolve().parent / "public"
    create_index(public / "data", public / "lookup")
