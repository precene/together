import pino from "pino";
import { describe, expect, it, vi } from "vitest";

import { ExpiredSessionsJob } from "../../src/jobs/expire-sessions.js";
import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";

describe("ExpiredSessionsJob", () => {
  it("cleans runtime state for every row deleted from PostgreSQL", async () => {
    const expiredAt = new Date("2026-10-03T12:00:00.000Z");
    const sessionIds = [toSessionId("5QEZBq"), toSessionId("EXPRD1")];
    const execute = vi.fn().mockResolvedValue(sessionIds);
    const onExpired = vi.fn().mockResolvedValue(undefined);
    const job = new ExpiredSessionsJob(
      { execute },
      onExpired,
      pino({ level: "silent" }),
      60_000,
      () => expiredAt,
    );

    await job.runOnce();

    expect(execute).toHaveBeenCalledOnce();
    expect(onExpired).toHaveBeenCalledTimes(2);
    expect(onExpired).toHaveBeenCalledWith(sessionIds[0], expiredAt);
    expect(onExpired).toHaveBeenCalledWith(sessionIds[1], expiredAt);
  });
});
