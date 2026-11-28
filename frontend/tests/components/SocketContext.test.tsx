
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  render,
  screen,
} from "@testing-library/react";

import {
  SocketProvider,
  useSocket,
} from "@/context/SocketContext";

const mocks = vi.hoisted(() => ({
  io: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
  io: mocks.io,
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

type Listener = (...args: unknown[]) => void;

function createMockSocket() {
  const listeners = new Map<string, Listener>();

  const managerListeners =
    new Map<string, Listener>();

  return {
    connected: false,
    active: false,

    connect: vi.fn(),
    disconnect: vi.fn(),

    on: vi.fn(
      (event: string, listener: Listener) => {
        listeners.set(event, listener);
      },
    ),

    off: vi.fn(
      (event: string, listener: Listener) => {
        if (listeners.get(event) === listener) {
          listeners.delete(event);
        }
      },
    ),

    io: {
      on: vi.fn(
        (event: string, listener: Listener) => {
          managerListeners.set(event, listener);
        },
      ),

      off: vi.fn(
        (event: string, listener: Listener) => {
          if (
            managerListeners.get(event) === listener
          ) {
            managerListeners.delete(event);
          }
        },
      ),
    },

    trigger(event: string, ...args: unknown[]) {
      listeners.get(event)?.(...args);
    },

    triggerManager(
      event: string,
      ...args: unknown[]
    ) {
      managerListeners.get(event)?.(...args);
    },
  };
}

let socket: ReturnType<typeof createMockSocket>;

const customer = {
  _id: "customer-1",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

function Consumer() {
  const {
    socket,
    isConnected,
    socketError,
  } = useSocket();

  return (
    <div>
      <p data-testid="socket">
        {socket ? "Available" : "Unavailable"}
      </p>

      <p data-testid="connection">
        {isConnected ? "Connected" : "Disconnected"}
      </p>

      <p data-testid="error">
        {socketError ?? "No error"}
      </p>
    </div>
  );
}

function renderProvider() {
  return render(
    <SocketProvider>
      <Consumer />
    </SocketProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();

  socket = createMockSocket();

  mocks.io.mockReturnValue(socket);

  mocks.useAuth.mockReturnValue({
    user: customer,
    authLoading: false,
  });

  vi.spyOn(console, "log")
    .mockImplementation(() => {});

  vi.spyOn(console, "error")
    .mockImplementation(() => {});
});

// ======================================
// INITIALIZATION
// ======================================

describe("SocketContext initialization", () => {
  it("requires SocketProvider", () => {
    expect(() => render(<Consumer />))
      .toThrow(
        "useSocket must be used inside SocketProvider",
      );
  });

  it("does not connect unauthenticated users", () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      authLoading: false,
    });

    renderProvider();

    expect(mocks.io).not.toHaveBeenCalled();

    expect(screen.getByTestId("socket"))
      .toHaveTextContent("Unavailable");
  });

  it("waits for authentication to finish", () => {
    mocks.useAuth.mockReturnValue({
      user: customer,
      authLoading: true,
    });

    renderProvider();

    expect(mocks.io).not.toHaveBeenCalled();
  });

  it("creates an authenticated socket connection", () => {
    renderProvider();

    expect(mocks.io).toHaveBeenCalledTimes(1);

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("socket"))
      .toHaveTextContent("Available");
  });

  it("configures credentials and reconnection", () => {
    renderProvider();

    expect(mocks.io).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        withCredentials: true,
        autoConnect: false,
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
        randomizationFactor: 0.5,
        timeout: 10000,
        transports: ["polling", "websocket"],
        forceNew: true,
      }),
    );
  });

  it("registers all lifecycle listeners", () => {
    renderProvider();

    for (const event of [
      "connect",
      "disconnect",
      "connect_error",
    ]) {
      expect(socket.on).toHaveBeenCalledWith(
        event,
        expect.any(Function),
      );
    }

    expect(socket.io.on).toHaveBeenCalledWith(
      "reconnect_failed",
      expect.any(Function),
    );
  });
});

// ======================================
// CONNECTION LIFECYCLE
// ======================================

describe("SocketContext connection lifecycle", () => {
  it("starts in disconnected state", () => {
    renderProvider();

    expect(screen.getByTestId("connection"))
      .toHaveTextContent("Disconnected");
  });

  it("updates state after connecting", () => {
    renderProvider();

    act(() => {
      socket.trigger("connect");
    });

    expect(screen.getByTestId("connection"))
      .toHaveTextContent("Connected");

    expect(screen.getByTestId("error"))
      .toHaveTextContent("No error");
  });

  it("handles transport disconnection", () => {
    renderProvider();

    act(() => {
      socket.trigger("connect");
      socket.trigger("disconnect", "transport close");
    });

    expect(screen.getByTestId("connection"))
      .toHaveTextContent("Disconnected");

    expect(screen.getByTestId("error"))
      .toHaveTextContent("No error");
  });

  it("handles server-initiated disconnection", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "disconnect",
        "io server disconnect",
      );
    });

    expect(screen.getByTestId("error"))
      .toHaveTextContent(
        "Real-time connection ended by server",
      );
  });

  it("handles temporary connection errors", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "connect_error",
        new Error("Network unavailable"),
      );
    });

    expect(screen.getByTestId("error"))
      .toHaveTextContent("Network unavailable");

    expect(socket.disconnect)
      .not.toHaveBeenCalled();
  });

  it("provides a fallback connection error", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "connect_error",
        new Error(""),
      );
    });

    expect(screen.getByTestId("error"))
      .toHaveTextContent(
        "Unable to establish real-time connection",
      );
  });

  it.each([
    "AUTH_REQUIRED",
    "INVALID_SESSION",
    "SESSION_EXPIRED",
    "CONNECTION_LIMIT",
  ])(
    "disconnects after terminal error %s",
    (code) => {
      renderProvider();

      act(() => {
        socket.trigger(
          "connect_error",
          Object.assign(
            new Error("Connection rejected"),
            { data: { code } },
          ),
        );
      });

      expect(socket.disconnect)
        .toHaveBeenCalledTimes(1);

      expect(screen.getByTestId("error"))
        .toHaveTextContent("Connection rejected");
    },
  );

  it("clears previous errors after connecting", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "connect_error",
        new Error("Network unavailable"),
      );
    });

    act(() => {
      socket.trigger("connect");
    });

    expect(screen.getByTestId("error"))
      .toHaveTextContent("No error");
  });

  it("handles reconnection exhaustion", () => {
    renderProvider();

    act(() => {
      socket.triggerManager("reconnect_failed");
    });

    expect(screen.getByTestId("error"))
      .toHaveTextContent(
        "Real-time connection unavailable. Using fallback updates.",
      );
  });
});

// ======================================
// NETWORK RECOVERY
// ======================================

describe("SocketContext network recovery", () => {
  it("reconnects when network becomes available", () => {
    renderProvider();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(socket.connect)
      .toHaveBeenCalledTimes(2);
  });

  it("does not reconnect an already connected socket", () => {
    renderProvider();

    socket.connected = true;

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);
  });

  it("does not interrupt active reconnection", () => {
    renderProvider();

    socket.active = true;

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);
  });

  it("does not reconnect after server disconnection", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "disconnect",
        "io server disconnect",
      );

      window.dispatchEvent(new Event("online"));
    });

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);
  });

  it("does not reconnect after session expiry", () => {
    renderProvider();

    act(() => {
      socket.trigger(
        "connect_error",
        Object.assign(
          new Error("Session expired"),
          {
            data: {
              code: "SESSION_EXPIRED",
            },
          },
        ),
      );

      window.dispatchEvent(new Event("online"));
    });

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);
  });
});

// ======================================
// ACCOUNT ISOLATION AND CLEANUP
// ======================================

describe("SocketContext cleanup", () => {
  it("disconnects when the provider unmounts", () => {
    const { unmount } = renderProvider();

    unmount();

    expect(socket.disconnect)
      .toHaveBeenCalledTimes(1);
  });

  it("removes socket listeners on unmount", () => {
    const { unmount } = renderProvider();

    unmount();

    for (const event of [
      "connect",
      "disconnect",
      "connect_error",
    ]) {
      expect(socket.off).toHaveBeenCalledWith(
        event,
        expect.any(Function),
      );
    }

    expect(socket.io.off).toHaveBeenCalledWith(
      "reconnect_failed",
      expect.any(Function),
    );
  });

  it("removes the network recovery listener", () => {
    const { unmount } = renderProvider();

    unmount();

    window.dispatchEvent(new Event("online"));

    expect(socket.connect)
      .toHaveBeenCalledTimes(1);
  });

  it("disconnects after logout", () => {
    const { rerender } = renderProvider();

    mocks.useAuth.mockReturnValue({
      user: null,
      authLoading: false,
    });

    rerender(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(socket.disconnect)
      .toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("socket"))
      .toHaveTextContent("Unavailable");
  });

  it("isolates connections between accounts", () => {
    const { rerender } = renderProvider();

    const newSocket = createMockSocket();

    mocks.io.mockReturnValue(newSocket);

    mocks.useAuth.mockReturnValue({
      user: {
        ...customer,
        _id: "customer-2",
      },
      authLoading: false,
    });

    rerender(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(socket.disconnect)
      .toHaveBeenCalledTimes(1);

    expect(newSocket.connect)
      .toHaveBeenCalledTimes(1);

    expect(mocks.io)
      .toHaveBeenCalledTimes(2);
  });

  it("recreates the connection when the role changes", () => {
    const { rerender } = renderProvider();

    const newSocket = createMockSocket();

    mocks.io.mockReturnValue(newSocket);

    mocks.useAuth.mockReturnValue({
      user: {
        ...customer,
        role: "restaurant_owner",
      },
      authLoading: false,
    });

    rerender(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(socket.disconnect)
      .toHaveBeenCalledTimes(1);

    expect(newSocket.connect)
      .toHaveBeenCalledTimes(1);
  });

  it("preserves connections for the same identity", () => {
    const { rerender } = renderProvider();

    mocks.useAuth.mockReturnValue({
      user: {
        ...customer,
        name: "Updated Customer",
      },
      authLoading: false,
    });

    rerender(
      <SocketProvider>
        <Consumer />
      </SocketProvider>,
    );

    expect(mocks.io)
      .toHaveBeenCalledTimes(1);

    expect(socket.disconnect)
      .not.toHaveBeenCalled();
  });
});
