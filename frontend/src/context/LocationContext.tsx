"use client";

import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export interface DeliveryLocation {
  city: string;
  area: string;
}

interface LocationContextType {
  location: DeliveryLocation | null;

  setLocation: (
    location: DeliveryLocation,
  ) => void;

  clearLocation: () => void;

  locationLoaded: boolean;
}

const STORAGE_KEY =
  "foodnest_delivery_location";

const LOCATION_EVENT =
  "foodnest:location-changed";

const LocationContext = createContext<
  LocationContextType | undefined
>(undefined);

interface LocationSnapshot {
  location: DeliveryLocation | null;
  loaded: boolean;
}

const SERVER_SNAPSHOT: LocationSnapshot = {
  location: null,
  loaded: false,
};

const EMPTY_SNAPSHOT: LocationSnapshot = {
  location: null,
  loaded: true,
};

let cachedRaw: string | null | undefined;

let cachedSnapshot: LocationSnapshot =
  EMPTY_SNAPSHOT;

// ======================================
// READ LOCATION
// ======================================

function getSnapshot(): LocationSnapshot {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY);

    if (raw === cachedRaw) {
      return cachedSnapshot;
    }

    let location: DeliveryLocation | null =
      null;

    if (raw) {
      const parsed: unknown =
        JSON.parse(raw);

      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "city" in parsed &&
        "area" in parsed &&
        typeof parsed.city === "string" &&
        typeof parsed.area === "string" &&
        parsed.city.trim() &&
        parsed.area.trim()
      ) {
        location = {
          city: parsed.city.trim(),
          area: parsed.area.trim(),
        };
      }
    }

    cachedRaw = raw;

    cachedSnapshot = {
      location,
      loaded: true,
    };

    return cachedSnapshot;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

// ======================================
// SERVER SNAPSHOT
// ======================================

function getServerSnapshot(): LocationSnapshot {
  return SERVER_SNAPSHOT;
}

// ======================================
// SUBSCRIBE TO LOCATION CHANGES
// ======================================

function subscribe(callback: () => void) {
  function handleStorage(
    event: StorageEvent,
  ) {
    if (
      event.key === STORAGE_KEY ||
      event.key === null
    ) {
      callback();
    }
  }

  window.addEventListener(
    "storage",
    handleStorage,
  );

  window.addEventListener(
    LOCATION_EVENT,
    callback,
  );

  return () => {
    window.removeEventListener(
      "storage",
      handleStorage,
    );

    window.removeEventListener(
      LOCATION_EVENT,
      callback,
    );
  };
}

// ======================================
// LOCATION PROVIDER
// ======================================

export function LocationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const location = snapshot.location;

  const locationLoaded = snapshot.loaded;

  // ====================================
  // SET LOCATION
  // ====================================

  const setLocation = useCallback(
    (newLocation: DeliveryLocation) => {
      const normalized = {
        city: newLocation.city.trim(),
        area: newLocation.area.trim(),
      };

      if (
        !normalized.city ||
        !normalized.area
      ) {
        return;
      }

      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(normalized),
        );

        window.dispatchEvent(
          new Event(LOCATION_EVENT),
        );
      } catch (error) {
        console.error(
          "Failed to save location:",
          error,
        );
      }
    },
    [],
  );

  // ====================================
  // CLEAR LOCATION
  // ====================================

  const clearLocation = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);

      window.dispatchEvent(
        new Event(LOCATION_EVENT),
      );
    } catch (error) {
      console.error(
        "Failed to clear location:",
        error,
      );
    }
  }, []);

  // ====================================
  // MEMOIZED CONTEXT VALUE
  // ====================================

  const contextValue = useMemo(
    () => ({
      location,
      setLocation,
      clearLocation,
      locationLoaded,
    }),
    [
      location,
      setLocation,
      clearLocation,
      locationLoaded,
    ],
  );

  return (
    <LocationContext.Provider
      value={contextValue}
    >
      {children}
    </LocationContext.Provider>
  );
}

// ======================================
// LOCATION HOOK
// ======================================

export function useLocation() {
  const context = useContext(LocationContext);

  if (!context) {
    throw new Error(
      "useLocation must be used inside LocationProvider",
    );
  }

  return context;
}
