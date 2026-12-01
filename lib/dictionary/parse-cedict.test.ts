import { describe, expect, it } from "vitest";
import { parseCedict, parseCedictLine } from "./parse-cedict";

describe("parseCedictLine", () => {
  it("parses traditional, simplified, pinyin and definitions", () => {
    expect(parseCedictLine("漢字 汉字 [han4 zi4] /Chinese character/CL:個|个/")).toEqual({
      traditional: "漢字",
      simplified: "汉字",
      pinyin: "han4 zi4",
      definitions: ["Chinese character", "CL:個|个"],
    });
  });

  it("keeps CC-CEDICT's own pinyin spelling (normalizing happens at comparison time)", () => {
    expect(parseCedictLine("綠 绿 [lu:4] /green/")?.pinyin).toBe("lu:4");
    expect(parseCedictLine("北京 北京 [Bei3 jing1] /Beijing/")?.pinyin).toBe("Bei3 jing1");
  });

  it("handles Windows line endings and trailing spaces", () => {
    expect(parseCedictLine("好 好 [hao3] /good/\r")?.definitions).toEqual(["good"]);
  });

  it.each([
    ["# CC-CEDICT comment"],
    [""],
    ["好 好 hao3 /good/"], // no brackets
    ["好 好 [hao3] /"], // no definitions
  ])("returns null for %j", (line) => {
    expect(parseCedictLine(line)).toBeNull();
  });
});

describe("parseCedict", () => {
  const file = [
    "# CC-CEDICT",
    "#! version=1",
    "好 好 [hao3] /good/well/",
    "好 好 [hao4] /to be fond of/",
    "not a dictionary line",
    "好 好 [hao3] /well/proper/", // same key as line 3: merged
    "",
  ].join("\r\n");

  it("skips comments, reports malformed lines and merges duplicate keys", () => {
    const result = parseCedict(file);
    expect(result.entries).toEqual([
      { traditional: "好", simplified: "好", pinyin: "hao3", definitions: ["good", "well", "proper"] },
      { traditional: "好", simplified: "好", pinyin: "hao4", definitions: ["to be fond of"] },
    ]);
    expect(result.skipped).toEqual(["not a dictionary line"]);
    expect(result.merged).toBe(1);
  });
});
