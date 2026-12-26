import {findRows, graphUrl, indexUrl} from "./data";

const data = [
  "台灣積體電路製造股份有限公司\t22099131\t1\t3\t",
  "台積電機有限公司\t54900838\t0\t0\t",
  "臺灣測試公司\t00000016\t1\t1\t台灣測試公司",
  "基金\t\t0\t1\t"
].join("\n") + "\n";

test("look up literals, alternate characters, long IDs and compound names", () => {
  expect(findRows(data, "[", 10).rows).toEqual([]);
  expect(findRows(data, "台灣 測試", 10).rows[0][1]).toBe("00000016");
  expect(findRows(data, "００００００１６", 10).rows[0][1]).toBe("00000016");
  expect(findRows(data, "基金", 10).rows[0][1]).toBeNull();
  expect(findRows(data, "tsmc", 10).rows[0].slice(1)).toEqual(["22099131", 1, 3]);
  const matches = findRows(data, "臺積電", 10);
  expect(matches.rows.map(row => row[1])).toEqual(["22099131", "54900838"]);
  expect(findRows(data, "台積電", 1).total).toBe(2);
  expect(findRows(data, "", 2).rows.length).toBe(2);
});

test("link parameters retain literal names and original query", () => {
  const name = "A+B & #1";
  const path = graphUrl(name, null, "甲&乙");
  const params = new URLSearchParams(path.split("?")[1]);
  expect(params.get("name")).toBe(name);
  expect(params.get("q")).toBe("甲&乙");
  expect(indexUrl("")).toBe("/index");
});
