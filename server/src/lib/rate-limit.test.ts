import { describe, expect, test } from "bun:test";
import { createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  test("allows up to the limit, then blocks", () => {
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => 0 });
    expect([rl.allow("a"), rl.allow("a"), rl.allow("a"), rl.allow("a")]).toEqual([true, true, true, false]);
  });

  test("keys are independent", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(rl.allow("a")).toBe(true);
    expect(rl.allow("b")).toBe(true);
    expect(rl.allow("a")).toBe(false);
  });

  test("the window slides: allowed again once old hits expire, exactly at the boundary", () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect(rl.allow("a")).toBe(true);   // t=0
    t = 500; expect(rl.allow("a")).toBe(true);
    t = 999; expect(rl.allow("a")).toBe(false);   // hit at 0 is still inside the window
    t = 1000; expect(rl.allow("a")).toBe(true);   // hit at 0 expired (age == windowMs), 500 remains
    t = 1001; expect(rl.allow("a")).toBe(false);  // 500 and 1000 are inside the window
  });

  test("blocked attempts do not extend the block", () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    rl.allow("a");
    for (t = 100; t < 1000; t += 100) expect(rl.allow("a")).toBe(false);
    t = 1000;
    expect(rl.allow("a")).toBe(true);
  });
});
