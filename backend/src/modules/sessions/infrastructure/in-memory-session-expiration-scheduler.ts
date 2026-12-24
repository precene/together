import type { SessionExpirationScheduler } from "../application/session-expiration-scheduler.js";
import type { SessionId } from "../domain/session-id.js";

type ScheduledExpiration = {
  expiresAt: Date;
  timer: NodeJS.Timeout;
};

export type ExpirationCallback = (
  sessionId: SessionId,
  expiresAt: Date,
) => Promise<void>;

export class InMemorySessionExpirationScheduler implements SessionExpirationScheduler {
  private readonly scheduled = new Map<SessionId, ScheduledExpiration>();

  constructor(
    private readonly onExpired: ExpirationCallback,
    private readonly now: () => number = Date.now,
    private readonly onError: (
      error: unknown,
      sessionId: SessionId,
    ) => void = () => undefined,
  ) {}

  schedule(sessionId: SessionId, expiresAt: Date): void {
    const existing = this.scheduled.get(sessionId);

    if (existing?.expiresAt.getTime() === expiresAt.getTime()) {
      return;
    }

    if (existing) {
      clearTimeout(existing.timer);
    }

    const delay = Math.max(0, expiresAt.getTime() - this.now());
    const timer = setTimeout(() => {
      this.scheduled.delete(sessionId);
      void this.onExpired(sessionId, expiresAt).catch((error: unknown) => {
        this.onError(error, sessionId);
      });
    }, delay);

    timer.unref();
    this.scheduled.set(sessionId, { expiresAt, timer });
  }

  stop(): void {
    for (const { timer } of this.scheduled.values()) {
      clearTimeout(timer);
    }
    this.scheduled.clear();
  }
}
