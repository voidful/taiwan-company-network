import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from lookup import search
from prepare_web import create_index, read, write
from update import build_snapshot, company_id


def company(cid, name, *links, old=False, state="核准設立"):
    return {
        "id": cid, "公司名稱": name,
        ("公司狀況" if old else "登記現況"): state,
        "代表人姓名": "測試", "資本總額(元)": "10,000", "公司所在地": "測試",
        "董監事名單": [{"所代表法人": link} for link in links],
    }


class Snapshot(unittest.TestCase):
    def test_identifiers_and_status(self):
        self.assertEqual(company_id(16), "00000016")
        for invalid in [0, "00000000", "999999999", "12.3", None]:
            self.assertIsNone(company_id(invalid))
        data = build_snapshot([
            company(16, "甲", old=True), company(2, "乙"), company(3, ""),
            dict(company(4, "丁", old=True), 登記現況="解散"),
            dict(company(5, "戊"), 代表人姓名=None),
        ])
        self.assertEqual(set(data["graph"]), {"甲", "乙"})
        self.assertEqual(data["company_details"]["甲"]["id"], "00000016")
        self.assertEqual(data["registration_details"]["乙"], {"id": "00000002", "資本總額": 10000})
        self.assertEqual(data["snapshot"]["counts"]["missingCompanyKey"], 1)

    def test_integrity(self):
        with self.assertRaises(ValueError):
            build_snapshot([company(1, "甲"), company(1, "乙")])
        with self.assertRaises(ValueError):
            build_snapshot([company(1, "甲", ["unexpected"])])

    def test_id_over_name_and_duplicates(self):
        data = build_snapshot([
            company(1, "甲"), company(2, "乙"), company(3, "乙"),
            company(4, "丙", [0, "甲"], [1, "甲舊名"], [2, "乙"], [0, "乙"], [8, "甲"]),
        ])
        self.assertEqual(data["name_matches"], {"丙": ["乙"]})
        self.assertEqual(data["graph"]["丙"]["in"], ["甲", "乙〔00000002〕", "乙", "甲〔00000008〕"])
        self.assertEqual(data["graph"]["乙〔00000003〕"]["out"], [])
        for source in data["graph"]["丙"]["in"]:
            self.assertEqual(data["graph"][source]["out"], ["丙"])
        self.assertEqual(data["snapshot"]["counts"]["edges"], 4)

    def test_web_and_cli(self):
        data = build_snapshot([
            company(22099131, "台灣積體電路製造股份有限公司", [0, "基金"]),
            company(2, "台積電機有限公司", [22099131, "台積電"], old=True)
        ])
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name, obj in data.items():
                write(folder, name, obj)
            create_index(folder, folder)
            for query in ["tsmc", "臺積電", "２２０９９１３１", "台灣 電路"]:
                hit = search(folder, query)["results"][0]
                self.assertEqual(hit["id"], "22099131")
                self.assertEqual(hit["in"][0]["matchedBy"], "name")
                self.assertEqual(hit["out"][0]["matchedBy"], "id")
            self.assertEqual(search(folder, "台積電", limit=1)["total"], 2)
            self.assertEqual(search(folder, "[")["total"], 0)
            for text in ["", "  "]:
                with self.assertRaises(ValueError):
                    search(folder, text)
            self.assertEqual(read(folder, "company-31")["22099131"]["outgoing"], 1)
            with gzip.open(folder / "links.json.gz") as file:
                self.assertEqual(json.load(file)["byName"], data["name_matches"])
            with gzip.open(folder / "directory.tsv.gz", "rt", encoding="utf-8") as file:
                self.assertEqual(len(file.readlines()), 3)
