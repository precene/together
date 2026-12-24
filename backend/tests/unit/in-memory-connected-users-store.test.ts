import { describe, expect, it } from "vitest";

import { toSessionId } from "../../src/modules/sessions/domain/session-id.js";
import { InMemoryConnectedUsersStore } from "../../src/modules/sessions/infrastructure/in-memory-connected-users-store.js";

describe("InMemoryConnectedUsersStore", () => {
  it("deduplicates multiple sockets from the same browser", () => {
    const store = new InMemoryConnectedUsersStore();
    const sessionId = toSessionId("5QEZBq");

    expect(store.connect(sessionId, "browser-a", "socket-1")).toBe(1);
    expect(store.connect(sessionId, "browser-a", "socket-2")).toBe(1);
    expect(store.connect(sessionId, "browser-b", "socket-3")).toBe(2);
    expect(store.count(sessionId)).toBe(2);
  });

  it("keeps a browser connected until its final socket leaves", () => {
    const store = new InMemoryConnectedUsersStore();
    const sessionId = toSessionId("5QEZBq");

    store.connect(sessionId, "browser-a", "socket-1");
    store.connect(sessionId, "browser-a", "socket-2");

    expect(store.disconnect(sessionId, "browser-a", "socket-1")).toBe(1);
    expect(store.disconnect(sessionId, "browser-a", "socket-2")).toBe(0);
    expect(store.count(sessionId)).toBe(0);
  });

  it("tracks each session independently", () => {
    const store = new InMemoryConnectedUsersStore();
    const firstSession = toSessionId("5QEZBq");
    const secondSession = toSessionId("ROOM02");

    store.connect(firstSession, "browser-a", "socket-1");
    store.connect(secondSession, "browser-a", "socket-2");

    expect(store.count(firstSession)).toBe(1);
    expect(store.count(secondSession)).toBe(1);
  });
});
