import { describe, expect, it } from "vitest";

import {
  connectedUsersPayloadSchema,
  documentSyncPayloadSchema,
  documentUpdatePayloadSchema,
  joinSessionPayloadSchema,
  joinSessionResultSchema,
  MAX_DOCUMENT_UPDATE_BYTES,
  sessionDetailsSchema,
  sessionExpiredPayloadSchema,
  sessionIdSchema,
} from "../src/index.js";

const session = {
  sessionId: "Ab12Cd",
  createdAt: "2026-10-04T10:00:00.000Z",
  expiresAt: "2026-10-05T10:00:00.000Z",
};

describe("session contracts", () => {
  it("accepts six-character Base62 session IDs only", () => {
    expect(sessionIdSchema.safeParse("Ab12Cd").success).toBe(true);
    expect(sessionIdSchema.safeParse("short").success).toBe(false);
    expect(sessionIdSchema.safeParse("invalid!").success).toBe(false);
  });

  it("validates session details and socket lifecycle payloads", () => {
    expect(sessionDetailsSchema.parse(session)).toEqual(session);
    expect(
      joinSessionPayloadSchema.parse({
        sessionId: session.sessionId,
        clientId: "d9428888-122b-11e1-b85c-61cd3cbb3210",
      }),
    ).toBeDefined();
    expect(
      connectedUsersPayloadSchema.parse({
        sessionId: session.sessionId,
        count: 2,
      }),
    ).toBeDefined();
    expect(
      sessionExpiredPayloadSchema.parse({
        sessionId: session.sessionId,
        expiredAt: session.expiresAt,
      }),
    ).toBeDefined();
  });

  it("validates successful and failed join acknowledgements", () => {
    expect(
      joinSessionResultSchema.parse({
        ok: true,
        session,
        connectedUsers: 1,
      }),
    ).toBeDefined();
    expect(
      joinSessionResultSchema.parse({
        ok: false,
        error: { code: "SESSION_NOT_FOUND", message: "Not found" },
      }),
    ).toBeDefined();
  });
});

describe("document contracts", () => {
  it("accepts document updates within the size limit", () => {
    const update = new Uint8Array([1, 2, 3]);

    expect(documentUpdatePayloadSchema.parse({ update }).update).toEqual(
      update,
    );
    expect(documentSyncPayloadSchema.parse({ stateVector: update })).toEqual({
      stateVector: update,
    });
  });

  it("rejects document updates over the size limit", () => {
    const oversizedUpdate = new Uint8Array(MAX_DOCUMENT_UPDATE_BYTES + 1);

    expect(
      documentUpdatePayloadSchema.safeParse({ update: oversizedUpdate })
        .success,
    ).toBe(false);
  });
});
