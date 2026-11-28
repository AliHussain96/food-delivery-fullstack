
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
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import FavoriteButton from "@/components/FavoriteButton";

import { useAuth } from "@/context/AuthContext";

import type { AuthUser } from "@/services/authService";

import {
  checkFavorite,
  addFavorite,
  removeFavorite,
} from "@/services/favoriteService";

// ======================================
// MOCK DEPENDENCIES
// ======================================

const { push } = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
  }),
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/services/favoriteService", () => ({
  checkFavorite: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
}));

const useAuthMock = vi.mocked(useAuth);

const checkFavoriteMock =
  vi.mocked(checkFavorite);

const addFavoriteMock =
  vi.mocked(addFavorite);

const removeFavoriteMock =
  vi.mocked(removeFavorite);

const restaurantId =
  "507f1f77bcf86cd799439011";

const otherRestaurantId =
  "507f1f77bcf86cd799439012";

const customer: AuthUser = {
  _id: "507f1f77bcf86cd799439013",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

function mockAuth(
  user: AuthUser | null,
  authLoading = false,
) {
  useAuthMock.mockReturnValue({
    user,
    authLoading,
    refreshUser: vi.fn(async () => {}),
    clearUser: vi.fn(),
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>(
    (res, rej) => {
      resolve = res;
      reject = rej;
    },
  );

  return {
    promise,
    resolve,
    reject,
  };
}

function addButton() {
  return screen.getByRole("button", {
    name: "Add to favorites",
  });
}

function removeButton() {
  return screen.getByRole("button", {
    name: "Remove from favorites",
  });
}

beforeEach(() => {
  vi.resetAllMocks();

  mockAuth(customer);

  checkFavoriteMock.mockResolvedValue(false);

  addFavoriteMock.mockImplementation(
    async () =>
      undefined as Awaited<
        ReturnType<typeof addFavorite>
      >,
  );

  removeFavoriteMock.mockImplementation(
    async () =>
      undefined as Awaited<
        ReturnType<typeof removeFavorite>
      >,
  );
});

// ======================================
// AUTHENTICATION
// ======================================

describe("FavoriteButton authentication", () => {
  it("should disable the button during authentication loading", () => {
    mockAuth(null, true);

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    expect(addButton()).toBeDisabled();

    expect(checkFavoriteMock)
      .not.toHaveBeenCalled();
  });

  it("should not check favorite status for guests", () => {
    mockAuth(null);

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    expect(addButton()).toBeEnabled();

    expect(checkFavoriteMock)
      .not.toHaveBeenCalled();
  });

  it("should redirect guests to login", async () => {
    mockAuth(null);

    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await user.click(addButton());

    expect(push)
      .toHaveBeenCalledExactlyOnceWith("/login");

    expect(addFavoriteMock)
      .not.toHaveBeenCalled();

    expect(removeFavoriteMock)
      .not.toHaveBeenCalled();
  });

  it("should check status after authentication finishes", async () => {
    mockAuth(null, true);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    mockAuth(customer);

    rerender(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    expect(checkFavoriteMock)
      .toHaveBeenCalledExactlyOnceWith(
        restaurantId,
      );
  });
});

// ======================================
// INITIAL FAVORITE STATUS
// ======================================

describe("Favorite status", () => {
  it("should fetch the initial favorite status", async () => {
    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    expect(checkFavoriteMock)
      .toHaveBeenCalledExactlyOnceWith(
        restaurantId,
      );
  });

  it("should disable the button while checking status", async () => {
    const request = deferred<boolean>();

    checkFavoriteMock.mockReturnValueOnce(
      request.promise,
    );

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    expect(addButton()).toBeDisabled();

    expect(
      screen.getByText("..."),
    ).toBeInTheDocument();

    await act(async () => {
      request.resolve(false);
    });

    expect(addButton()).toBeEnabled();
  });

  it("should display an unselected favorite state", async () => {
    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    expect(addButton()).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    expect(addButton()).toHaveTextContent("♡");
  });

  it("should display an existing favorite", async () => {
    checkFavoriteMock.mockResolvedValueOnce(true);

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    expect(removeButton()).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    expect(removeButton()).toHaveTextContent("♥");
  });

  it("should handle favorite status request failures", async () => {
    checkFavoriteMock.mockRejectedValueOnce(
      new Error("Network error"),
    );

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Unable to load favorite status",
    );

    expect(addButton()).toBeEnabled();
  });
});

// ======================================
// ADD FAVORITE
// ======================================

describe("Add favorite", () => {
  it("should add the correct restaurant", async () => {
    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(addFavoriteMock)
      .toHaveBeenCalledExactlyOnceWith(
        restaurantId,
      );

    expect(removeFavoriteMock)
      .not.toHaveBeenCalled();
  });

  it("should update the selected favorite state", async () => {
    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(removeButton()).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("should not call the removal callback when adding", async () => {
    const user = userEvent.setup();

    const onRemoved = vi.fn();

    render(
      <FavoriteButton
        restaurantId={restaurantId}
        onRemoved={onRemoved}
      />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(onRemoved).not.toHaveBeenCalled();
  });

  it("should display add favorite errors", async () => {
    addFavoriteMock.mockRejectedValueOnce(
      new Error("Unable to add restaurant"),
    );

    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Unable to add restaurant",
    );

    expect(addButton()).toBeEnabled();

    expect(addButton()).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});

// ======================================
// REMOVE FAVORITE
// ======================================

describe("Remove favorite", () => {
  beforeEach(() => {
    checkFavoriteMock.mockResolvedValue(true);
  });

  it("should remove the correct restaurant", async () => {
    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    await user.click(removeButton());

    expect(removeFavoriteMock)
      .toHaveBeenCalledExactlyOnceWith(
        restaurantId,
      );

    expect(addFavoriteMock)
      .not.toHaveBeenCalled();
  });

  it("should reset the selected state after removal", async () => {
    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    await user.click(removeButton());

    expect(addButton()).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("should call the removal callback", async () => {
    const user = userEvent.setup();

    const onRemoved = vi.fn();

    render(
      <FavoriteButton
        restaurantId={restaurantId}
        onRemoved={onRemoved}
      />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    await user.click(removeButton());

    expect(onRemoved)
      .toHaveBeenCalledExactlyOnceWith(
        restaurantId,
      );
  });

  it("should preserve favorite state when removal fails", async () => {
    removeFavoriteMock.mockRejectedValueOnce(
      new Error("Removal failed"),
    );

    const user = userEvent.setup();

    const onRemoved = vi.fn();

    render(
      <FavoriteButton
        restaurantId={restaurantId}
        onRemoved={onRemoved}
      />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    await user.click(removeButton());

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Removal failed");

    expect(removeButton()).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    expect(onRemoved).not.toHaveBeenCalled();
  });
});

// ======================================
// LOADING AND ERROR HANDLING
// ======================================

describe("Favorite request handling", () => {
  it("should prevent duplicate requests during an update", async () => {
    const request = deferred<
      Awaited<ReturnType<typeof addFavorite>>
    >();

    addFavoriteMock.mockReturnValueOnce(
      request.promise,
    );

    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(addButton()).toBeDisabled();

    await user.click(addButton());

    expect(addFavoriteMock)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      request.resolve(
        undefined as Awaited<
          ReturnType<typeof addFavorite>
        >,
      );
    });

    expect(removeButton()).toBeEnabled();
  });

  it("should display a fallback error for unknown failures", async () => {
    addFavoriteMock.mockRejectedValueOnce(
      "Unknown failure",
    );

    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Unable to update favorite",
    );
  });

  it("should clear previous errors when retrying", async () => {
    addFavoriteMock.mockRejectedValueOnce(
      new Error("First request failed"),
    );

    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    expect(
      screen.getByRole("alert"),
    ).toBeInTheDocument();

    await user.click(addButton());

    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();

    expect(removeButton()).toBeEnabled();
  });

  it("should support adding and removing consecutively", async () => {
    const user = userEvent.setup();

    render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await user.click(addButton());

    await user.click(removeButton());

    expect(addFavoriteMock)
      .toHaveBeenCalledTimes(1);

    expect(removeFavoriteMock)
      .toHaveBeenCalledTimes(1);

    expect(addButton()).toBeEnabled();
  });
});

// ======================================
// RACE CONDITIONS
// ======================================

describe("Favorite state synchronization", () => {
  it("should refresh status when the restaurant changes", async () => {
    checkFavoriteMock
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    rerender(
      <FavoriteButton
        restaurantId={otherRestaurantId}
      />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    expect(checkFavoriteMock)
      .toHaveBeenLastCalledWith(
        otherRestaurantId,
      );
  });

  it("should ignore stale restaurant status responses", async () => {
    const firstRequest = deferred<boolean>();

    checkFavoriteMock
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce(false);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    rerender(
      <FavoriteButton
        restaurantId={otherRestaurantId}
      />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await act(async () => {
      firstRequest.resolve(true);
    });

    expect(addButton()).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("should ignore stale status request errors", async () => {
    const firstRequest = deferred<boolean>();

    checkFavoriteMock
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce(false);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    rerender(
      <FavoriteButton
        restaurantId={otherRestaurantId}
      />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    await act(async () => {
      firstRequest.reject(
        new Error("Stale request"),
      );
    });

    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();
  });

  it("should refresh favorite status when the user changes", async () => {
    checkFavoriteMock
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    mockAuth({
      ...customer,
      _id: "507f1f77bcf86cd799439014",
    });

    rerender(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(addButton()).toBeEnabled();
    });

    expect(checkFavoriteMock)
      .toHaveBeenCalledTimes(2);
  });

  it("should reset favorite state after logout", async () => {
    checkFavoriteMock.mockResolvedValueOnce(true);

    const { rerender } = render(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    await waitFor(() => {
      expect(removeButton()).toBeEnabled();
    });

    mockAuth(null);

    rerender(
      <FavoriteButton restaurantId={restaurantId} />,
    );

    expect(addButton()).toBeEnabled();

    expect(addButton()).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
