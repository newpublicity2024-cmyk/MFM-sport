import { describe, expect, it } from "vitest";
import { clip, hasArabic, ogLines, wrapWords } from "../ogText";

describe("ogText", () => {
  it("wraps on word boundaries", () => {
    expect(wrapWords("a bb ccc dddd", 6)).toEqual([["a", "bb"], ["ccc"], ["dddd"]]);
    expect(wrapWords("averyveryverylongword x", 5)).toEqual([["averyveryverylongword"], ["x"]]);
  });

  it("reverses Arabic word order so the first word sits on the right", () => {
    expect(ogLines("الرجاء يفوز على الوداد", 40, 3)).toEqual(["الوداد على يفوز الرجاء"]);
  });

  it("keeps a run of Latin words and numbers in its own order", () => {
    expect(ogLines("فوز Real Madrid 3-1 اليوم", 60, 3)).toEqual(["اليوم Real Madrid 3-1 فوز"]);
  });

  it("leaves a line with no Arabic untouched", () => {
    expect(ogLines("MFM Sport", 40, 3)).toEqual(["MFM Sport"]);
  });

  it("caps the lines and marks the cut", () => {
    const lines = ogLines("واحد اثنان ثلاثة أربعة خمسة ستة", 11, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].startsWith("أربعة…")).toBe(true);
  });

  it("detects Arabic", () => {
    expect(hasArabic("MFM")).toBe(false);
    expect(hasArabic("MFM سبور")).toBe(true);
  });
});

describe("clip", () => {
  it("never cuts an emoji in half", () => {
    const title = "a".repeat(159) + "⚽️🏆";
    const out = clip(title, 160);
    expect(Array.from(out)).toHaveLength(160);
    expect(out.endsWith("⚽")).toBe(true);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(out)).toBe(false);
  });

  it("drops lone surrogates from the input", () => {
    expect(clip("ok\uD83D", 10)).toBe("ok");
    expect(clip("\uDC00ok", 10)).toBe("ok");
  });
});
