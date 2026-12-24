import { createSession, type Session } from "../domain/session.js";
import type { SessionIdGenerator } from "./session-id-generator.js";
import {
  SessionIdCollisionError,
  type SessionRepository,
} from "./session-repository.js";

const MAX_ID_GENERATION_ATTEMPTS = 5;

export interface Clock {
  now(): Date;
}

export interface CreateSessionHandler {
  execute(): Promise<Session>;
}

export class CreateSession implements CreateSessionHandler {
  constructor(
    private readonly repository: SessionRepository,
    private readonly idGenerator: SessionIdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<Session> {
    const createdAt = this.clock.now();

    for (let attempt = 0; attempt < MAX_ID_GENERATION_ATTEMPTS; attempt += 1) {
      const session = createSession(this.idGenerator.generate(), createdAt);

      try {
        await this.repository.create(session);
        return session;
      } catch (error) {
        if (!(error instanceof SessionIdCollisionError)) {
          throw error;
        }
      }
    }

    throw new Error("Unable to allocate a unique session ID");
  }
}
