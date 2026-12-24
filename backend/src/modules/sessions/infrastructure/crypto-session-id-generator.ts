import { randomInt } from "node:crypto";

import type { SessionIdGenerator } from "../application/session-id-generator.js";
import { toSessionId, type SessionId } from "../domain/session-id.js";

const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SESSION_ID_LENGTH = 6;

export class CryptoSessionIdGenerator implements SessionIdGenerator {
  generate(): SessionId {
    let value = "";

    for (let index = 0; index < SESSION_ID_LENGTH; index += 1) {
      value += BASE62_ALPHABET[randomInt(BASE62_ALPHABET.length)];
    }

    return toSessionId(value);
  }
}
