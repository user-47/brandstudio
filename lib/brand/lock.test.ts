import { describe, expect, it } from "vitest";
import { lockDecision } from "./lock";

describe("lockDecision", () => {
  it("lets everything through when no brand is locked", () => {
    expect(lockDecision("/", "GET", null)).toBeNull();
    expect(lockDecision("/api/brands/other", "DELETE", null)).toBeNull();
  });

  it("sends the brand list, onboarding and other brands to the locked brand", () => {
    expect(lockDecision("/", "GET", "no-q")).toEqual({ redirect: "/b/no-q" });
    expect(lockDecision("/new", "GET", "no-q")).toEqual({ redirect: "/b/no-q" });
    expect(lockDecision("/b/other/ideas", "GET", "no-q")).toEqual({ redirect: "/b/no-q" });
    expect(lockDecision("/b/no-q/ideas", "GET", "no-q")).toBeNull();
  });

  it("refuses other brands, brand creation and kit edits in the API", () => {
    expect(lockDecision("/api/brands", "POST", "no-q")).toMatchObject({ status: 403 });
    expect(lockDecision("/api/brands/other/ideas", "POST", "no-q")).toMatchObject({ status: 404 });
    expect(lockDecision("/api/brands/no-q", "PUT", "no-q")).toMatchObject({ status: 403 });
    expect(lockDecision("/api/brands/no-q", "DELETE", "no-q")).toMatchObject({ status: 403 });
    expect(lockDecision("/api/brands/no-q", "GET", "no-q")).toBeNull();
    expect(lockDecision("/api/brands/no-q/ideas", "POST", "no-q")).toBeNull();
    expect(lockDecision("/api/brands/no-q/sync", "POST", "no-q")).toBeNull();
  });
});
