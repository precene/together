import { describe, expect, it } from "vitest";

import { SocketEventRateLimiter } from "../../src/infrastructure/socket/rate-limiter.js";

describe("SocketEventRateLimiter", () => {
  it("blocks events beyond the limit and allows them after the window passes", () => {
    let now = 1_000;
    const limiter = new SocketEventRateLimiter({
      maxEvents: 2,
      windowMilliseconds: 1_000,
      now: () => now,
    });

    expect(limiter.consume()).toBe(true);
    now = 1_200;
    expect(limiter.consume()).toBe(true);
    now = 1_500;
    expect(limiter.consume()).toBe(false);

    now = 2_001;
    expect(limiter.consume()).toBe(true);
  });
});
