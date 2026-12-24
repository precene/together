import type { SessionId } from "./session-id.js";

export const SESSION_TTL_MILLISECONDS = 24 * 60 * 60 * 1_000;

export type Session = Readonly<{
  id: SessionId;
  createdAt: Date;
  expiresAt: Date;
}>;

export function createSession(id: SessionId, createdAt: Date): Session {
  const normalizedCreatedAt = new Date(createdAt);

  return {
    id,
    createdAt: normalizedCreatedAt,
    expiresAt: new Date(
      normalizedCreatedAt.getTime() + SESSION_TTL_MILLISECONDS,
    ),
  };
}

export function isSessionExpired(session: Session, now: Date): boolean {
  return now.getTime() >= session.expiresAt.getTime();
}
