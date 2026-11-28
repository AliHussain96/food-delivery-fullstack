
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  renderHook,
} from "@testing-library/react";

import type { ReactNode } from "react";

import {
  LocationProvider,
  useLocation,
  type DeliveryLocation,
} from "@/context/LocationContext";

const STORAGE_KEY =
  "foodnest_delivery_location";

const LOCATION_EVENT =
  "foodnest:location-changed";

const firstLocation: DeliveryLocation = {
  city: "Udaipur",
  area: "Hiran Magri",
};

const secondLocation: DeliveryLocation = {
  city: "Jaipur",
  area: "Malviya Nagar",
};

// ======================================
// TEST HELPERS
// ======================================

function wrapper({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <LocationProvider>
      {children}
    </LocationProvider>
  );
}

function renderLocation() {
  return renderHook(
    () => useLocation(),
    { wrapper },
  );
}

function saveLocation(
  location: DeliveryLocation,
) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(location),
  );
}

beforeEach(() => {
  localStorage.clear();
});

// ======================================
// INITIAL LOCATION
// ======================================

describe("Initial delivery location", () => {
  it("should initialize without a selected location", () => {
    const { result } =
      renderLocation();

    expect(result.current.location)
      .toBeNull();

    expect(result.current.locationLoaded)
      .toBe(true);
  });

  it("should load a previously saved location", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    expect(result.current.location)
      .toEqual(firstLocation);
  });

  it("should normalize previously stored locations", () => {
    saveLocation({
      city: "  Udaipur  ",
      area: "  Hiran Magri  ",
    });

    const { result } =
      renderLocation();

    expect(result.current.location)
      .toEqual(firstLocation);
  });
});

// ======================================
// SET DELIVERY LOCATION
// ======================================

describe("Set delivery location", () => {
  it("should set the delivery location", () => {
    const { result } =
      renderLocation();

    act(() => {
      result.current.setLocation(
        firstLocation,
      );
    });

    expect(result.current.location)
      .toEqual(firstLocation);
  });

  it("should update an existing location", () => {
    const { result } =
      renderLocation();

    act(() => {
      result.current.setLocation(
        firstLocation,
      );

      result.current.setLocation(
        secondLocation,
      );
    });

    expect(result.current.location)
      .toEqual(secondLocation);
  });

  it("should trim whitespace from location values", () => {
    const { result } =
      renderLocation();

    act(() => {
      result.current.setLocation({
        city: "  Udaipur  ",
        area: "  Hiran Magri  ",
      });
    });

    expect(result.current.location)
      .toEqual(firstLocation);
  });

  it("should persist normalized location values", () => {
    const { result } =
      renderLocation();

    act(() => {
      result.current.setLocation({
        city: " Udaipur ",
        area: " Hiran Magri ",
      });
    });

    expect(
      JSON.parse(
        localStorage.getItem(
          STORAGE_KEY,
        )!,
      ),
    ).toEqual(firstLocation);
  });

  it.each([
    { city: "", area: "Hiran Magri" },
    { city: "Udaipur", area: "" },
    { city: "", area: "" },
    { city: "   ", area: "Hiran Magri" },
    { city: "Udaipur", area: "   " },
  ])(
    "should ignore invalid locations: %j",
    (location) => {
      const { result } =
        renderLocation();

      act(() => {
        result.current.setLocation(
          location,
        );
      });

      expect(result.current.location)
        .toBeNull();

      expect(
        localStorage.getItem(
          STORAGE_KEY,
        ),
      ).toBeNull();
    },
  );

  it("should preserve an existing location when an invalid update is provided", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    act(() => {
      result.current.setLocation({
        city: "",
        area: "",
      });
    });

    expect(result.current.location)
      .toEqual(firstLocation);
  });

  it("should support location names containing special characters", () => {
    const { result } =
      renderLocation();

    const location = {
      city: "Udaipur",
      area: "Sector 4 & 5",
    };

    act(() => {
      result.current.setLocation(
        location,
      );
    });

    expect(result.current.location)
      .toEqual(location);
  });
});

// ======================================
// CLEAR LOCATION
// ======================================

describe("Clear delivery location", () => {
  it("should clear the selected location", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    act(() => {
      result.current.clearLocation();
    });

    expect(result.current.location)
      .toBeNull();

    expect(result.current.locationLoaded)
      .toBe(true);
  });

  it("should remove the location from localStorage", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    act(() => {
      result.current.clearLocation();
    });

    expect(
      localStorage.getItem(
        STORAGE_KEY,
      ),
    ).toBeNull();
  });

  it("should safely clear an empty location", () => {
    const { result } =
      renderLocation();

    expect(() => {
      act(() => {
        result.current.clearLocation();
      });
    }).not.toThrow();

    expect(result.current.location)
      .toBeNull();
  });
});

// ======================================
// LOCATION PERSISTENCE
// ======================================

describe("Location persistence", () => {
  it("should persist location after remounting", () => {
    const first = renderLocation();

    act(() => {
      first.result.current.setLocation(
        firstLocation,
      );
    });

    first.unmount();

    const second = renderLocation();

    expect(second.result.current.location)
      .toEqual(firstLocation);
  });

  it("should preserve cleared location after remounting", () => {
    saveLocation(firstLocation);

    const first = renderLocation();

    act(() => {
      first.result.current.clearLocation();
    });

    first.unmount();

    const second = renderLocation();

    expect(second.result.current.location)
      .toBeNull();
  });
});

// ======================================
// STORED LOCATION VALIDATION
// ======================================

describe("Stored location validation", () => {
  it("should handle malformed JSON", () => {
    localStorage.setItem(
      STORAGE_KEY,
      "invalid-json",
    );

    const { result } =
      renderLocation();

    expect(result.current.location)
      .toBeNull();

    expect(result.current.locationLoaded)
      .toBe(true);
  });

  it.each([
    null,
    {},
    [],
    "invalid",
    123,
    { city: "Udaipur" },
    { area: "Hiran Magri" },
    { city: 123, area: "Hiran Magri" },
    { city: "Udaipur", area: 123 },
    { city: "", area: "Hiran Magri" },
    { city: "Udaipur", area: "" },
    { city: " ", area: " " },
  ])(
    "should reject invalid stored location: %j",
    (data) => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(data),
      );

      const { result } =
        renderLocation();

      expect(result.current.location)
        .toBeNull();

      expect(result.current.locationLoaded)
        .toBe(true);
    },
  );

  it("should ignore unexpected stored properties", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...firstLocation,
        unexpected: "value",
      }),
    );

    const { result } =
      renderLocation();

    expect(result.current.location)
      .toEqual(firstLocation);
  });
});

// ======================================
// LOCATION SYNCHRONIZATION
// ======================================

describe("Location synchronization", () => {
  it("should synchronize location changes between providers", () => {
    const first = renderLocation();
    const second = renderLocation();

    act(() => {
      first.result.current.setLocation(
        firstLocation,
      );
    });

    expect(second.result.current.location)
      .toEqual(firstLocation);
  });

  it("should synchronize cleared locations", () => {
    saveLocation(firstLocation);

    const first = renderLocation();
    const second = renderLocation();

    act(() => {
      first.result.current.clearLocation();
    });

    expect(second.result.current.location)
      .toBeNull();
  });

  it("should synchronize cross-tab storage changes", () => {
    const { result } =
      renderLocation();

    act(() => {
      saveLocation(secondLocation);

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: STORAGE_KEY,
        }),
      );
    });

    expect(result.current.location)
      .toEqual(secondLocation);
  });

  it("should synchronize cross-tab location removal", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    act(() => {
      localStorage.removeItem(
        STORAGE_KEY,
      );

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: STORAGE_KEY,
        }),
      );
    });

    expect(result.current.location)
      .toBeNull();
  });

  it("should handle localStorage clear events", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    act(() => {
      localStorage.clear();

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: null,
        }),
      );
    });

    expect(result.current.location)
      .toBeNull();
  });

  it("should ignore unrelated storage events", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    const originalLocation =
      result.current.location;

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated-key",
        }),
      );
    });

    expect(result.current.location)
      .toBe(originalLocation);
  });

  it("should respond to the custom location event", () => {
    const { result } =
      renderLocation();

    act(() => {
      saveLocation(firstLocation);

      window.dispatchEvent(
        new Event(LOCATION_EVENT),
      );
    });

    expect(result.current.location)
      .toEqual(firstLocation);
  });
});

// ======================================
// STORAGE FAILURE HANDLING
// ======================================

describe("Location storage failures", () => {
  it("should safely handle storage read failures", () => {
    vi.spyOn(
      Storage.prototype,
      "getItem",
    ).mockImplementation(() => {
      throw new Error(
        "Storage unavailable",
      );
    });

    const { result } =
      renderLocation();

    expect(result.current.location)
      .toBeNull();

    expect(result.current.locationLoaded)
      .toBe(true);
  });

  it("should safely handle storage write failures", () => {
    const { result } =
      renderLocation();

    const logger = vi.spyOn(
      console,
      "error",
    ).mockImplementation(() => {});

    vi.spyOn(
      Storage.prototype,
      "setItem",
    ).mockImplementation(() => {
      throw new Error("Storage full");
    });

    expect(() => {
      act(() => {
        result.current.setLocation(
          firstLocation,
        );
      });
    }).not.toThrow();

    expect(result.current.location)
      .toBeNull();

    expect(logger).toHaveBeenCalled();
  });

  it("should preserve the location when storage removal fails", () => {
    saveLocation(firstLocation);

    const { result } =
      renderLocation();

    const logger = vi.spyOn(
      console,
      "error",
    ).mockImplementation(() => {});

    vi.spyOn(
      Storage.prototype,
      "removeItem",
    ).mockImplementation(() => {
      throw new Error("Storage unavailable");
    });

    act(() => {
      result.current.clearLocation();
    });

    expect(result.current.location)
      .toEqual(firstLocation);

    expect(logger).toHaveBeenCalled();
  });
});

// ======================================
// CONTEXT SAFETY AND PERFORMANCE
// ======================================

describe("Location context safety", () => {
  it("should require LocationProvider", () => {
    expect(() =>
      renderHook(() => useLocation()),
    ).toThrow(
      "useLocation must be used inside LocationProvider",
    );
  });

  it("should preserve location references across rerenders", () => {
    saveLocation(firstLocation);

    const { result, rerender } =
      renderLocation();

    const originalLocation =
      result.current.location;

    rerender();

    expect(result.current.location)
      .toBe(originalLocation);
  });

  it("should preserve callback references", () => {
    const { result, rerender } =
      renderLocation();

    const setLocation =
      result.current.setLocation;

    const clearLocation =
      result.current.clearLocation;

    rerender();

    expect(result.current.setLocation)
      .toBe(setLocation);

    expect(result.current.clearLocation)
      .toBe(clearLocation);
  });

  it("should remove event listeners when unmounted", () => {
    const removeListener = vi.spyOn(
      window,
      "removeEventListener",
    );

    const { unmount } =
      renderLocation();

    unmount();

    expect(removeListener)
      .toHaveBeenCalledWith(
        "storage",
        expect.any(Function),
      );

    expect(removeListener)
      .toHaveBeenCalledWith(
        LOCATION_EVENT,
        expect.any(Function),
      );
  });
});
