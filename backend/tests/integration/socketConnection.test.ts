import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import User from "../../src/models/User";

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
  disconnectTestSockets,
  waitForSocketEvent,
} from "../setup/socketHelpers";

import {
  getIO,
  getUserRoom,
  emitToUser,
  initializeSocket,
  disconnectUser,
} from "../../src/socket/socketServer";

let customer: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

let server: Awaited<
  ReturnType<typeof startTestSocketServer>
>;

// ======================================
// TEST SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
});

beforeEach(async () => {
  server = await startTestSocketServer();

  customer = await createAuthenticatedUser(
    "customer",
  );
});

afterEach(async () => {
  await disconnectTestSockets();

  await stopTestSocketServer();

  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// SERVER INITIALIZATION
// ======================================

describe("Socket server initialization", () => {
  it("should initialize the socket server", () => {
    expect(getIO()).toBe(server.socketServer);
  });

  it("should return the existing socket instance", () => {
    const instance = initializeSocket(
      server.httpServer,
    );

    expect(instance).toBe(server.socketServer);
  });

  it("should generate private user room names", () => {
    expect(getUserRoom(customer.userId))
      .toBe(`user:${customer.userId}`);
  });

  it("should enforce maximum payload configuration", () => {
    expect(
      getIO().engine.opts.maxHttpBufferSize,
    ).toBe(64 * 1024);
  });

  it("should configure heartbeat settings", () => {
    expect(
      getIO().engine.opts.pingInterval,
    ).toBe(25000);

    expect(
      getIO().engine.opts.pingTimeout,
    ).toBe(20000);
  });
});

// ======================================
// SUCCESSFUL CONNECTIONS
// ======================================

describe("Successful socket connections", () => {
  it("should connect using a valid authentication cookie", async () => {
    const { socket, data } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    expect(socket.connected).toBe(true);

    expect(data).toEqual({
      success: true,

      userId: customer.userId,

      role: "customer",

      message: "Real-time connection established",
    });
  });

  it.each([
    "customer",
    "restaurant_owner",
    "admin",
    "delivery_partner",
  ] as const)(
    "should connect authenticated %s users",
    async (role) => {
      const user = await createAuthenticatedUser(
        role,
      );

      const { socket, data } =
        await connectTestSocket({
          cookie: user.cookie,
        });

      expect(socket.connected).toBe(true);

      expect(data.userId).toBe(user.userId);
      expect(data.role).toBe(role);
    },
  );

  it.each([
    "websocket",
    "polling",
  ] as const)(
    "should support %s transport",
    async (transport) => {
      const { socket } =
        await connectTestSocket({
          cookie: customer.cookie,
          transport,
        });

      expect(socket.connected).toBe(true);

      expect(socket.io.engine.transport.name)
        .toBe(transport);
    },
  );
});

// ======================================
// PRIVATE USER ROOMS
// ======================================

describe("Private socket rooms", () => {
  it("should join the authenticated user's private room", async () => {
    const { socket } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    const room = getUserRoom(customer.userId);

    const members =
      await getIO().in(room).fetchSockets();

    expect(members).toHaveLength(1);

    expect(members[0].id).toBe(socket.id);
  });

  it("should keep different users in separate rooms", async () => {
    const otherUser =
      await createAuthenticatedUser("customer");

    const first = await connectTestSocket({
      cookie: customer.cookie,
    });

    const second = await connectTestSocket({
      cookie: otherUser.cookie,
    });

    const firstRoom = await getIO()
      .in(getUserRoom(customer.userId))
      .fetchSockets();

    const secondRoom = await getIO()
      .in(getUserRoom(otherUser.userId))
      .fetchSockets();

    expect(firstRoom).toHaveLength(1);
    expect(secondRoom).toHaveLength(1);

    expect(firstRoom[0].id)
      .toBe(first.socket.id);

    expect(secondRoom[0].id)
      .toBe(second.socket.id);
  });

  it("should support multiple connections for one user", async () => {
    await connectTestSocket({
      cookie: customer.cookie,
    });

    await connectTestSocket({
      cookie: customer.cookie,
    });

    const members = await getIO()
      .in(getUserRoom(customer.userId))
      .fetchSockets();

    expect(members).toHaveLength(2);
  });
});

// ======================================
// PRIVATE EVENT DELIVERY
// ======================================

describe("Private socket event delivery", () => {
  it("should deliver events to the intended user", async () => {
    const { socket } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    const payload = {
      orderId: "test-order",
      status: "confirmed",
    };

    const received = waitForSocketEvent(
      socket,
      "order:status_updated",
    );

    emitToUser(
      customer.userId,
      "order:status_updated",
      payload,
    );

    expect(await received).toEqual(payload);
  });

  it("should deliver events to every connection of a user", async () => {
    const first = await connectTestSocket({
      cookie: customer.cookie,
    });

    const second = await connectTestSocket({
      cookie: customer.cookie,
    });

    const firstEvent = waitForSocketEvent(
      first.socket,
      "test:event",
    );

    const secondEvent = waitForSocketEvent(
      second.socket,
      "test:event",
    );

    const payload = {
      message: "Private event",
    };

    emitToUser(
      customer.userId,
      "test:event",
      payload,
    );

    expect(await firstEvent).toEqual(payload);
    expect(await secondEvent).toEqual(payload);
  });

  it("should not leak private events to other users", async () => {
    const otherUser =
      await createAuthenticatedUser("customer");

    const first = await connectTestSocket({
      cookie: customer.cookie,
    });

    const second = await connectTestSocket({
      cookie: otherUser.cookie,
    });

    const leakedEvents: unknown[] = [];

    second.socket.on(
      "private:event",
      (data) => leakedEvents.push(data),
    );

    const received = waitForSocketEvent(
      first.socket,
      "private:event",
    );

    const barrier = waitForSocketEvent(
      second.socket,
      "test:barrier",
    );

    emitToUser(
      customer.userId,
      "private:event",
      { confidential: true },
    );

    emitToUser(
      otherUser.userId,
      "test:barrier",
      { complete: true },
    );

    expect(await received).toEqual({
      confidential: true,
    });

    await barrier;

    expect(leakedEvents).toHaveLength(0);
  });

  it("should safely emit to an offline user", () => {
    expect(() =>
      emitToUser(
        customer.userId,
        "notification:new",
        { message: "Offline notification" },
      ),
    ).not.toThrow();
  });
});

// ======================================
// USER DISCONNECTION
// ======================================

describe("Socket disconnection", () => {
  it("should disconnect all sockets belonging to a user", async () => {
    const first = await connectTestSocket({
      cookie: customer.cookie,
    });

    const second = await connectTestSocket({
      cookie: customer.cookie,
    });

    const firstDisconnect = waitForSocketEvent(
      first.socket,
      "disconnect",
    );

    const secondDisconnect = waitForSocketEvent(
      second.socket,
      "disconnect",
    );

    disconnectUser(customer.userId);

    await Promise.all([
      firstDisconnect,
      secondDisconnect,
    ]);

    expect(first.socket.connected).toBe(false);
    expect(second.socket.connected).toBe(false);

    const members = await getIO()
      .in(getUserRoom(customer.userId))
      .fetchSockets();

    expect(members).toHaveLength(0);
  });

  it("should not disconnect unrelated users", async () => {
    const otherUser =
      await createAuthenticatedUser("customer");

    const first = await connectTestSocket({
      cookie: customer.cookie,
    });

    const second = await connectTestSocket({
      cookie: otherUser.cookie,
    });

    const disconnected = waitForSocketEvent(
      first.socket,
      "disconnect",
    );

    disconnectUser(customer.userId);

    await disconnected;

    expect(first.socket.connected).toBe(false);
    expect(second.socket.connected).toBe(true);
  });
});
