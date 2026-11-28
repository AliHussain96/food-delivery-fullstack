
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import jwt from "jsonwebtoken";

import User from "../../src/models/User";

import {
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  startTestSocketServer,
  stopTestSocketServer,
  connectTestSocket,
  createTestSocket,
  getSocketConnectionError,
  waitForSocketEvent,
} from "../setup/socketHelpers";

import {
  getIO,
  getUserRoom,
  disconnectUser,
  emitToUser,
} from "../../src/socket/socketServer";

let customer: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

// ======================================
// TEST SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
});

beforeEach(async () => {
  await startTestSocketServer();

  customer = await createAuthenticatedUser(
    "customer",
  );
});

afterEach(async () => {
  vi.restoreAllMocks();

  await stopTestSocketServer();

  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// TEST HELPERS
// ======================================

// Create a cookie from an existing JWT without
// generating another token.

function createRawAuthCookie(
  token: string,
): string {
  return `${AUTH_COOKIE_NAME}=${token}`;
}

async function connectCustomer() {
  return connectTestSocket({
    cookie: customer.cookie,
  });
}

async function countUserConnections(
  userId = customer.userId,
) {
  const sockets = await getIO()
    .in(getUserRoom(userId))
    .fetchSockets();

  return sockets.length;
}

async function waitForConnectionCount(
  expected: number,
  userId = customer.userId,
) {
  await vi.waitFor(
    async () => {
      expect(
        await countUserConnections(userId),
      ).toBe(expected);
    },
    {
      timeout: 5000,
      interval: 50,
    },
  );
}

// Reuse existing JWT claims and signing
// configuration, changing only expiration.

function createExpiringToken(
  expiresInSeconds: number,
): string {
  const decoded = jwt.decode(customer.token);

  if (!decoded || typeof decoded === "string") {
    throw new Error("Invalid test JWT");
  }

  const {
    exp,
    iat,
    ...claims
  } = decoded;

  const secret = process.env.JWT_SECRET;

  if (
    process.env.NODE_ENV !== "test" ||
    !secret
  ) {
    throw new Error(
      "Test JWT configuration required",
    );
  }

  return jwt.sign(claims, secret, {
    algorithm: "HS256",
    expiresIn: expiresInSeconds,
  });
}

// ======================================
// PER-USER CONNECTION LIMIT
// ======================================

describe("Socket connection limits", () => {
  it("should allow five connections per user", async () => {
    for (let index = 0; index < 5; index++) {
      const { socket } = await connectCustomer();

      expect(socket.connected).toBe(true);
    }

    expect(
      await countUserConnections(),
    ).toBe(5);
  });

  it("should reject a sixth connection", async () => {
    for (let index = 0; index < 5; index++) {
      await connectCustomer();
    }

    const error =
      await getSocketConnectionError({
        cookie: customer.cookie,
      });

    expect(error.data?.code)
      .toBe("CONNECTION_LIMIT");

    expect(error.message)
      .toBe("Maximum active connections reached");

    expect(
      await countUserConnections(),
    ).toBe(5);
  });

  it("should release a connection slot after disconnection", async () => {
    const connections = [];

    for (let index = 0; index < 5; index++) {
      connections.push(
        await connectCustomer(),
      );
    }

    connections[0].socket.disconnect();

    await waitForConnectionCount(4);

    const replacement =
      await connectCustomer();

    expect(replacement.socket.connected)
      .toBe(true);

    expect(
      await countUserConnections(),
    ).toBe(5);
  });

  it("should enforce independent limits for different users", async () => {
    const otherUser =
      await createAuthenticatedUser(
        "customer",
      );

    for (let index = 0; index < 5; index++) {
      await connectCustomer();
    }

    const { socket } =
      await connectTestSocket({
        cookie: otherUser.cookie,
      });

    expect(socket.connected).toBe(true);

    expect(
      await countUserConnections(),
    ).toBe(5);

    expect(
      await countUserConnections(
        otherUser.userId,
      ),
    ).toBe(1);
  });

  it("should enforce limits during concurrent connections", async () => {
    const results = await Promise.allSettled(
      Array.from(
        { length: 8 },
        () => connectCustomer(),
      ),
    );

    await waitForConnectionCount(5);

    const successful = results.filter(
      (result) =>
        result.status === "fulfilled",
    );

    expect(successful).toHaveLength(5);

    expect(
      await countUserConnections(),
    ).toBe(5);
  });

  it("should release all slots after disconnectUser", async () => {
    for (let index = 0; index < 5; index++) {
      await connectCustomer();
    }

    disconnectUser(customer.userId);

    await waitForConnectionCount(0);

    const { socket } =
      await connectCustomer();

    expect(socket.connected).toBe(true);
  });
});

// ======================================
// JWT SESSION EXPIRATION
// ======================================

describe("Socket session expiration", () => {
  it("should reject expired JWT tokens", async () => {
    const token = createExpiringToken(-60);

    const error =
      await getSocketConnectionError({
        cookie: createRawAuthCookie(token),
      });

    expect(error.data?.code)
      .toBe("INVALID_SESSION");

    expect(
      await countUserConnections(),
    ).toBe(0);
  });

  it("should accept an unexpired JWT", async () => {
    const token = createExpiringToken(60);

    const { socket } =
      await connectTestSocket({
        cookie: createRawAuthCookie(token),
      });

    expect(socket.connected).toBe(true);
  });

  it("should automatically disconnect expired sessions", async () => {
    const token = createExpiringToken(3);

    const { socket } =
      await connectTestSocket({
        cookie: createRawAuthCookie(token),
      });

    expect(socket.connected).toBe(true);

    const disconnected =
      waitForSocketEvent<string>(
        socket,
        "disconnect",
        10000,
      );

    expect(await disconnected)
      .toBe("io server disconnect");

    expect(socket.connected).toBe(false);

    await waitForConnectionCount(0);
  });

  it("should release connection slots after session expiration", async () => {
    const token = createExpiringToken(3);

    const { socket } =
      await connectTestSocket({
        cookie: createRawAuthCookie(token),
      });

    await waitForSocketEvent(
      socket,
      "disconnect",
      10000,
    );

    await waitForConnectionCount(0);

    const replacement =
      await connectCustomer();

    expect(replacement.socket.connected)
      .toBe(true);
  });
});

// ======================================
// UNAUTHORIZED CLIENT EVENTS
// ======================================

describe("Unauthorized socket events", () => {
  it.each([
    "order:create",
    "order:update",
    "order:status_updated",
    "delivery:assigned",
    "notification:new",
    "join",
    "join-room",
    "admin:action",
  ])(
    "should reject unauthorized client event %s",
    async (event) => {
      const { socket } =
        await connectCustomer();

      const disconnected =
        waitForSocketEvent<string>(
          socket,
          "disconnect",
        );

      socket.emit(event, {
        userId: customer.userId,
        status: "delivered",
      });

      expect(await disconnected)
        .toBe("io server disconnect");

      expect(socket.connected).toBe(false);

      await waitForConnectionCount(0);
    },
  );

  it("should prevent users from joining another user's room", async () => {
    const otherUser =
      await createAuthenticatedUser(
        "customer",
      );

    const first = await connectCustomer();

    const second = await connectTestSocket({
      cookie: otherUser.cookie,
    });

    const disconnected =
      waitForSocketEvent(
        first.socket,
        "disconnect",
      );

    first.socket.emit("join-room", {
      room: getUserRoom(otherUser.userId),
    });

    await disconnected;

    const members = await getIO()
      .in(getUserRoom(otherUser.userId))
      .fetchSockets();

    expect(members).toHaveLength(1);

    expect(members[0].id)
      .toBe(second.socket.id);

    expect(second.socket.connected)
      .toBe(true);
  });

  it("should prevent forged server events from reaching other users", async () => {
    const otherUser =
      await createAuthenticatedUser(
        "customer",
      );

    const attacker = await connectCustomer();

    const recipient =
      await connectTestSocket({
        cookie: otherUser.cookie,
      });

    const received: unknown[] = [];

    recipient.socket.on(
      "notification:new",
      (data) => received.push(data),
    );

    const disconnected =
      waitForSocketEvent(
        attacker.socket,
        "disconnect",
      );

    attacker.socket.emit(
      "notification:new",
      {
        userId: otherUser.userId,
        message: "Forged notification",
      },
    );

    await disconnected;

    const barrier = waitForSocketEvent(
      recipient.socket,
      "test:barrier",
    );

    emitToUser(
      otherUser.userId,
      "test:barrier",
      {},
    );

    await barrier;

    expect(received).toHaveLength(0);

    expect(recipient.socket.connected)
      .toBe(true);
  });
});

// ======================================
// PAYLOAD SECURITY
// ======================================

describe("Socket payload restrictions", () => {
  it("should configure a 64 KB payload limit", () => {
    expect(
      getIO().engine.opts.maxHttpBufferSize,
    ).toBe(64 * 1024);
  });

  it("should disconnect clients sending oversized payloads", async () => {
    const { socket } =
      await connectCustomer();

    const disconnected =
      waitForSocketEvent(
        socket,
        "disconnect",
      );

    socket.emit("test:large_payload", {
      content: "a".repeat(128 * 1024),
    });

    await disconnected;

    expect(socket.connected).toBe(false);

    await waitForConnectionCount(0);
  });

  it("should preserve other connections after oversized payloads", async () => {
    const first = await connectCustomer();

    const second = await connectCustomer();

    const disconnected =
      waitForSocketEvent(
        first.socket,
        "disconnect",
      );

    first.socket.emit("test:large_payload", {
      content: "a".repeat(128 * 1024),
    });

    await disconnected;

    expect(first.socket.connected)
      .toBe(false);

    expect(second.socket.connected)
      .toBe(true);

    await waitForConnectionCount(1);
  });
});

// ======================================
// IP CONNECTION RATE LIMIT
// ======================================

describe("Socket IP rate limiting", () => {
  it("should reject connection attempts exceeding the IP limit", async () => {
    // Failed authentication attempts also count
    // toward the connection rate limit.

    for (let index = 0; index < 60; index++) {
      const error =
        await getSocketConnectionError();

      expect(error.data?.code)
        .toBe("AUTH_REQUIRED");
    }

    const rejected =
      await getSocketConnectionError({
        cookie: customer.cookie,
      });

    // Rejected at the transport handshake,
    // before JWT authentication.

    expect(rejected)
      .toBeInstanceOf(Error);

    expect(rejected.data?.code)
      .toBeUndefined();

    expect(
      await countUserConnections(),
    ).toBe(0);
  });

  it("should allow connection attempts after the rate-limit window expires", async () => {
    for (let index = 0; index < 60; index++) {
      const error =
        await getSocketConnectionError();

      expect(error.data?.code)
        .toBe("AUTH_REQUIRED");
    }

    await getSocketConnectionError({
      cookie: customer.cookie,
    });

    const originalNow = Date.now();

    const clock = vi.spyOn(Date, "now")
      .mockImplementation(
        () => originalNow + 61000,
      );

    try {
      const { socket } =
        await connectCustomer();

      expect(socket.connected).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });
});

// ======================================
// RECONNECTION
// ======================================

describe("Socket reconnection", () => {
  it("should reconnect users with valid credentials", async () => {
    const first = await connectCustomer();

    first.socket.disconnect();

    await waitForConnectionCount(0);

    const second = await connectCustomer();

    expect(second.socket.connected)
      .toBe(true);

    expect(second.data.userId)
      .toBe(customer.userId);
  });

  it("should restore the private room after reconnection", async () => {
    const first = await connectCustomer();

    first.socket.disconnect();

    await waitForConnectionCount(0);

    const second = await connectCustomer();

    const received = waitForSocketEvent(
      second.socket,
      "test:reconnected",
    );

    emitToUser(
      customer.userId,
      "test:reconnected",
      { success: true },
    );

    expect(await received).toEqual({
      success: true,
    });
  });

  it("should reject reconnection using invalid credentials", async () => {
    const first = await connectCustomer();

    first.socket.disconnect();

    await waitForConnectionCount(0);

    const error =
      await getSocketConnectionError({
        cookie: createRawAuthCookie(
          "invalid-token",
        ),
      });

    expect(error.data?.code)
      .toBe("INVALID_SESSION");
  });

  it("should reject reconnection after user deletion", async () => {
    const first = await connectCustomer();

    first.socket.disconnect();

    await waitForConnectionCount(0);

    await User.deleteOne({
      _id: customer.userId,
    });

    const error =
      await getSocketConnectionError({
        cookie: customer.cookie,
      });

    expect(error.data?.code)
      .toBe("INVALID_SESSION");
  });

  it("should support reconnecting the same socket client", async () => {
    const socket = createTestSocket({
      cookie: customer.cookie,
    });

    const firstConnection =
      waitForSocketEvent(
        socket,
        "socket:connected",
      );

    socket.connect();

    await firstConnection;

    socket.disconnect();

    await waitForConnectionCount(0);

    const secondConnection =
      waitForSocketEvent(
        socket,
        "socket:connected",
      );

    socket.connect();

    await secondConnection;

    expect(socket.connected).toBe(true);

    expect(
      await countUserConnections(),
    ).toBe(1);
  });
});

// ======================================
// SERVER DISCONNECTION SAFETY
// ======================================

describe("Socket disconnection safety", () => {
  it("should safely disconnect offline users", () => {
    expect(() =>
      disconnectUser(customer.userId),
    ).not.toThrow();
  });

  it("should safely handle repeated disconnection requests", async () => {
    await connectCustomer();

    disconnectUser(customer.userId);

    disconnectUser(customer.userId);

    await waitForConnectionCount(0);
  });
});
