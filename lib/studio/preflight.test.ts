import { describe, expect, it } from "vitest";
import { exportBlockers } from "./preflight";

describe("exportBlockers", () => {
  it("blocks a draft kit even when the render is clean", () => {
    expect(exportBlockers("draft", [])).toEqual(["This kit is still a draft. Review and approve it before exporting."]);
  });

  it("blocks an approved kit when the render has warnings", () => {
    expect(exportBlockers("approved", ["Headline is too long."])).toEqual(["Headline is too long."]);
  });

  it("blocks an approved kit when claims still need review", () => {
    expect(exportBlockers("approved", [], 1)).toEqual(["1 claim needs review before exporting."]);
    expect(exportBlockers("approved", [], 2)).toEqual(["2 claims need review before exporting."]);
  });

  it("allows an approved kit with reviewed claims and a clean render", () => {
    expect(exportBlockers("approved", [], 0)).toEqual([]);
  });
});
