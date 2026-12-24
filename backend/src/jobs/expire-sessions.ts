import type { Logger } from "pino";

import type { ExpireSessionsHandler } from "../modules/sessions/application/expire-sessions.js";
import type { SessionId } from "../modules/sessions/domain/session-id.js";

export type ExpiredSessionCallback = (
  sessionId: SessionId,
  expiredAt: Date,
) => Promise<void>;

export class ExpiredSessionsJob {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly expireSessions: ExpireSessionsHandler,
    private readonly onExpired: ExpiredSessionCallback,
    private readonly logger: Logger,
    private readonly intervalMilliseconds: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  start(): void {
    if (this.timer) {
      return;
    }

    void this.runOnce();
    this.timer = setInterval(
      () => void this.runOnce(),
      this.intervalMilliseconds,
    );
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async runOnce(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;

    try {
      const expiredSessionIds = await this.expireSessions.execute();
      const expiredAt = this.now();

      await Promise.all(
        expiredSessionIds.map((sessionId) =>
          this.onExpired(sessionId, expiredAt),
        ),
      );

      if (expiredSessionIds.length > 0) {
        this.logger.info(
          { expiredSessionCount: expiredSessionIds.length },
          "Expired sessions cleaned up",
        );
      }
    } catch (error) {
      this.logger.error({ err: error }, "Expired-session cleanup failed");
    } finally {
      this.running = false;
    }
  }
}
