"use client";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

import type {
  RestaurantPagination as Pagination,
} from "@/types/restaurantSearch";

interface Props {
  pagination: Pagination;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

export default function RestaurantPagination({
  pagination,
  loading = false,
  onPageChange,
}: Props) {
  const {
    total,
    page,
    limit,
    totalPages,
    hasNextPage,
    hasPreviousPage,
  } = pagination;

  if (total === 0) {
    return null;
  }

  const startItem =
    (page - 1) * limit + 1;

  const endItem =
    Math.min(page * limit, total);

  // Generate a maximum of five page buttons
  const firstPage = Math.max(
    1,
    Math.min(page - 2, totalPages - 4),
  );

  const lastPage = Math.min(
    totalPages,
    firstPage + 4,
  );

  const pages = Array.from(
    {
      length: Math.max(
        0,
        lastPage - firstPage + 1,
      ),
    },
    (_, index) => firstPage + index,
  );

  function changePage(newPage: number) {
    if (
      loading ||
      newPage < 1 ||
      newPage > totalPages ||
      newPage === page
    ) {
      return;
    }

    onPageChange(newPage);
  }

  const buttonClass =
    "flex h-10 min-w-10 items-center justify-center rounded-xl border border-orange-100 bg-white px-3 text-sm font-semibold text-gray-700 transition hover:border-orange-300 hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav
      aria-label="Restaurant pagination"
      className="mt-8 rounded-2xl border border-orange-100 bg-white p-5 shadow-sm"
    >

      <div className="flex flex-col items-center justify-between gap-5 lg:flex-row">

        {/* Results information */}
        <div className="text-center text-sm text-gray-500 lg:text-left">

          Showing{" "}

          <span className="font-semibold text-gray-900">
            {startItem}
          </span>

          {" "}to{" "}

          <span className="font-semibold text-gray-900">
            {endItem}
          </span>

          {" "}of{" "}

          <span className="font-semibold text-gray-900">
            {total}
          </span>

          {" "}restaurants

        </div>

        {/* Pagination controls */}
        <div className="flex flex-wrap items-center justify-center gap-2">

          {/* First page */}
          <button
            type="button"
            aria-label="First page"
            disabled={
              loading || !hasPreviousPage
            }
            onClick={() => changePage(1)}
            className={`${buttonClass} hidden sm:flex`}
          >
            <ChevronsLeft size={18} />
          </button>

          {/* Previous page */}
          <button
            type="button"
            aria-label="Previous page"
            disabled={
              loading || !hasPreviousPage
            }
            onClick={() =>
              changePage(page - 1)
            }
            className={buttonClass}
          >
            <ChevronLeft size={18} />
          </button>

          {/* Page numbers */}
          {pages.map((pageNumber) => (
            <button
              key={pageNumber}
              type="button"
              aria-label={`Page ${pageNumber}`}
              aria-current={
                page === pageNumber
                  ? "page"
                  : undefined
              }
              disabled={loading}
              onClick={() =>
                changePage(pageNumber)
              }
              className={`flex h-10 min-w-10 items-center justify-center rounded-xl px-3 text-sm font-semibold transition disabled:opacity-50 ${
                page === pageNumber
                  ? "bg-orange-500 text-white shadow-sm"
                  : "border border-orange-100 bg-white text-gray-700 hover:bg-orange-50"
              }`}
            >
              {pageNumber}
            </button>
          ))}

          {/* Next page */}
          <button
            type="button"
            aria-label="Next page"
            disabled={
              loading || !hasNextPage
            }
            onClick={() =>
              changePage(page + 1)
            }
            className={buttonClass}
          >
            <ChevronRight size={18} />
          </button>

          {/* Last page */}
          <button
            type="button"
            aria-label="Last page"
            disabled={
              loading || !hasNextPage
            }
            onClick={() =>
              changePage(totalPages)
            }
            className={`${buttonClass} hidden sm:flex`}
          >
            <ChevronsRight size={18} />
          </button>

        </div>

        {/* Current page */}
        <p className="text-xs font-medium text-gray-500">
          Page {page} of {totalPages}
        </p>

      </div>

    </nav>
  );
}
