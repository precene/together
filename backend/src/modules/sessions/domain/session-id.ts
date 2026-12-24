const SESSION_ID_PATTERN = /^[A-Za-z0-9]{6}$/;

declare const sessionIdBrand: unique symbol;

export type SessionId = string & {
  readonly [sessionIdBrand]: "SessionId";
};

export function toSessionId(value: string): SessionId {
  if (!SESSION_ID_PATTERN.test(value)) {
    throw new Error("Session ID must be six Base62 characters");
  }

  return value as SessionId;
}
