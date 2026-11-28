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
  TEST_ORIGIN,
} from "../setup/authHelpers";

import {
  startTestSocketServer,
  stopTestSocketServer,
  connectTestSocket,
  getSocketConnectionError,
} from "../setup/socketHelpers";

import {
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

import {
  getIO,
  getUserRoom,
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
  await stopTestSocketServer();

  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// MISSING AUTHENTICATION
// ======================================

describe("Missing socket authentication", () => {
  it("should reject missing cookies", async () => {
    const error =
      await getSocketConnectionError();

    expect(error.message)
      .toBe("Authentication required");

    expect(error.data?.code)
      .toBe("AUTH_REQUIRED");
  });

  it("should reject unrelated cookies", async () => {
    const error =
      await getSocketConnectionError({
        cookie: "theme=dark",
      });

    expect(error.data?.code)
      .toBe("AUTH_REQUIRED");
  });

  it("should reject empty authentication tokens", async () => {
    const error =
      await getSocketConnectionError({
        cookie: `${AUTH_COOKIE_NAME}=`,
      });

    expect(error.data?.code)
      .toBe("AUTH_REQUIRED");
  });
});

// ======================================
// INVALID AUTHENTICATION
// ======================================

describe("Invalid socket authentication", () => {
  it.each([
    "invalid-token",
    "abc.def.ghi",
    "123456",
    "null",
    "undefined",
  ])(
    "should reject invalid token %s",
    async (token) => {
      const error =
        await getSocketConnectionError({
          cookie: `${AUTH_COOKIE_NAME}=${token}`,
        });

      expect(error.message)
        .toBe("Invalid or expired session");

      expect(error.data?.code)
        .toBe("INVALID_SESSION");
    },
  );

  it("should reject tampered JWT signatures", async () => {
    const [header, payload, signature] =
      customer.token.split(".");

    const replacement =
      signature[0] === "a" ? "b" : "a";

    const tamperedToken = [
      header,
      payload,
      replacement + signature.slice(1),
    ].join(".");

    const error =
      await getSocketConnectionError({
        cookie:
          `${AUTH_COOKIE_NAME}=${tamperedToken}`,
      });

    expect(error.data?.code)
      .toBe("INVALID_SESSION");
  });

  it("should reject deleted users", async () => {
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

  it("should not register unauthorized sockets", async () => {
    await getSocketConnectionError({
      cookie: `${AUTH_COOKIE_NAME}=invalid`,
    });

    const sockets =
      await getIO().fetchSockets();

    expect(sockets).toHaveLength(0);
  });
});

// ======================================
// TRUSTED ORIGIN VALIDATION
// ======================================

describe("Socket origin validation", () => {
  it("should accept the trusted frontend origin", async () => {
    const { socket } =
      await connectTestSocket({
        cookie: customer.cookie,
        origin: TEST_ORIGIN,
      });

    expect(socket.connected).toBe(true);
  });

  it.each([
    "https://malicious.example.com",
    "http://localhost:3000.evil.example.com",
    "https://localhost:3000",
    "http://localhost:3001",
    "null",
  ])(
    "should reject untrusted origin %s",
    async (origin) => {
      const error =
        await getSocketConnectionError({
          cookie: customer.cookie,
          origin,
        });

      expect(error).toBeInstanceOf(Error);

      const sockets =
        await getIO().fetchSockets();

      expect(sockets).toHaveLength(0);
    },
  );

  it("should reject missing origins", async () => {
    const error =
      await getSocketConnectionError({
        cookie: customer.cookie,
        origin: null,
      });

    expect(error).toBeInstanceOf(Error);

    expect(
      await getIO().fetchSockets(),
    ).toHaveLength(0);
  });

  it("should reject untrusted polling connections", async () => {
    const error =
      await getSocketConnectionError({
        cookie: customer.cookie,
        origin: "https://malicious.example.com",
        transport: "polling",
      });

    expect(error).toBeInstanceOf(Error);

    expect(
      await getIO().fetchSockets(),
    ).toHaveLength(0);
  });
});

// ======================================
// DATABASE ROLE VERIFICATION
// ======================================

describe("Socket database role verification", () => {
  it("should use the current database role", async () => {
    await User.updateOne(
      { _id: customer.userId },
      {
        $set: {
          role: "restaurant_owner",
        },
      },
    );

    const { data } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    expect(data.role)
      .toBe("restaurant_owner");
  });

  it("should store authenticated user information", async () => {
    const { socket } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    const serverSocket =
      getIO().sockets.sockets.get(socket.id!);

    expect(serverSocket?.data.user)
      .toMatchObject({
        userId: customer.userId,

        role: "customer",

        expiresAt: expect.any(Number),
      });

    expect(
      serverSocket?.data.user.expiresAt,
    ).toBeGreaterThan(Date.now());
  });

  it("should associate rooms with the authenticated identity", async () => {
    const { socket } =
      await connectTestSocket({
        cookie: customer.cookie,
      });

    const serverSocket =
      getIO().sockets.sockets.get(socket.id!);

    expect(
      serverSocket?.rooms.has(
        getUserRoom(customer.userId),
      ),
    ).toBe(true);
  });
});
