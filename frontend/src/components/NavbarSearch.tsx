
"use client";

import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
} from "react";

import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  Search,
  ArrowRight,
  X,
} from "lucide-react";

interface NavbarSearchProps {
  onSearch?: () => void;
}

export default function NavbarSearch({
  onSearch,
}: NavbarSearchProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlSearch =
    searchParams.get("search") ?? "";

  const [search, setSearch] =
    useState(urlSearch);

  const [previousUrl, setPreviousUrl] =
    useState(urlSearch);

  const timerRef = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  // Synchronize browser navigation
  if (previousUrl !== urlSearch) {
    setPreviousUrl(urlSearch);
    setSearch(urlSearch);
  }

  // Cancel pending search when leaving the page
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [pathname]);

  // Search is allowed on these two pages only
  const showSearch =
    pathname === "/" ||
    pathname === "/restaurants";

  if (!showSearch) {
    return null;
  }

  function cancelPendingSearch() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function executeSearch(value: string) {
    if (
      pathname !== "/" &&
      pathname !== "/restaurants"
    ) {
      return;
    }

    const query = value.trim();

    const params = new URLSearchParams(
      searchParams.toString(),
    );

    if (query) {
      params.set("search", query);
    } else {
      params.delete("search");
    }

    const queryString = params.toString();

    const url = queryString
      ? `${pathname}?${queryString}`
      : pathname;

    router.replace(url, {
      scroll: false,
    });
  }

  // Live search with debounce
  function handleChange(value: string) {
    setSearch(value);

    cancelPendingSearch();

    timerRef.current = setTimeout(() => {
      executeSearch(value);
    }, 400);
  }

  // Manual search
  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    cancelPendingSearch();

    executeSearch(search);

    onSearch?.();
  }

  // Clear search
  function handleClear() {
    cancelPendingSearch();

    setSearch("");

    executeSearch("");
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="flex w-full items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/60 p-1.5 transition-all duration-300 focus-within:border-orange-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-orange-100"
    >
      <Search
        size={19}
        className="ml-2 shrink-0 text-orange-500"
      />

      <input
        type="text"
        value={search}
        onChange={(event) =>
          handleChange(event.target.value)
        }
        placeholder="Search dishes or restaurants..."
        aria-label="Search dishes or restaurants"
        maxLength={100}
        className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-gray-800 outline-none placeholder:text-gray-400"
      />

      {search && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-orange-100 hover:text-orange-600"
        >
          <X size={16} />
        </button>
      )}

      <button
        type="submit"
        aria-label="Search"
        className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-white transition-all hover:bg-orange-600 active:scale-95"
      >
        <ArrowRight size={17} />
      </button>

    </form>
  );
}
