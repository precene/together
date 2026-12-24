import type { SessionId } from "../domain/session-id.js";

export interface SessionIdGenerator {
  generate(): SessionId;
}
