import { afterEach, describe, expect, it, vi } from "vitest";

import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { InMemorySessionExpirationScheduler } from "../../src/modules/sessions/infrastructure/in-memory-session-expiration-scheduler.js";

describe("InMemorySessionExpirationScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("expires a session at its authoritative timestamp", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-10-02T12:00:00.000Z");
    vi.setSystemTime(now);
    const onExpired = vi.fn().mockResolvedValue(undefined);
    const scheduler = new InMemorySessionExpirationScheduler(onExpired);
    const sessionId = toSessionId("5QEZBq");
    const expiresAt = new Date(now.getTime() + 1_000);

    scheduler.schedule(sessionId, expiresAt);
    await vi.advanceTimersByTimeAsync(999);
    expect(onExpired).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onExpired).toHaveBeenCalledOnce();
    expect(onExpired).toHaveBeenCalledWith(sessionId, expiresAt);
  });

  it("does not create duplicate timers for the same expiration", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-10-02T12:00:00.000Z");
    vi.setSystemTime(now);
    const onExpired = vi.fn().mockResolvedValue(undefined);
    const scheduler = new InMemorySessionExpirationScheduler(onExpired);
    const sessionId = toSessionId("5QEZBq");
    const expiresAt = new Date(now.getTime() + 1_000);

    scheduler.schedule(sessionId, expiresAt);
    scheduler.schedule(sessionId, expiresAt);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(onExpired).toHaveBeenCalledOnce();
  });

  it("cancels scheduled expirations when stopped", async () => {
    vi.useFakeTimers();
    const onExpired = vi.fn().mockResolvedValue(undefined);
    const scheduler = new InMemorySessionExpirationScheduler(onExpired);

    scheduler.schedule(toSessionId("5QEZBq"), new Date(Date.now() + 1_000));
    scheduler.stop();
    await vi.runAllTimersAsync();

    expect(onExpired).not.toHaveBeenCalled();
  });
});
