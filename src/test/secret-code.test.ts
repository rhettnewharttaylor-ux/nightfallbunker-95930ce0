import { describe, expect, it } from "vitest";
import { isCelebrationCode } from "@/game/secret-code";

describe("secret celebration code", () => {
  it("accepts nightfall regardless of case or surrounding spaces", () => {
    expect(isCelebrationCode("nightfall")).toBe(true);
    expect(isCelebrationCode("  NIGHTFALL  ")).toBe(true);
  });

  it("does not turn existing cheat codes into celebrations", () => {
    expect(isCelebrationCode("3141")).toBe(false);
    expect(isCelebrationCode("liam2014")).toBe(false);
    expect(isCelebrationCode("nightfall-extra")).toBe(false);
  });
});
