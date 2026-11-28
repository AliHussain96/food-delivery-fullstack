
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import RestaurantPagination from
  "@/components/restaurants/RestaurantPagination";

import type {
  RestaurantPagination as Pagination,
} from "@/types/restaurantSearch";

const onPageChange = vi.fn();

function createPagination(
  page = 1,
  total = 100,
  limit = 10,
): Pagination {
  const totalPages = Math.ceil(
    total / limit,
  );

  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

function renderPagination(
  pagination = createPagination(),
  loading = false,
) {
  return render(
    <RestaurantPagination
      pagination={pagination}
      loading={loading}
      onPageChange={onPageChange}
    />,
  );
}

function pageButton(page: number) {
  return screen.getByRole("button", {
    name: `Page ${page}`,
  });
}

function navigationButton(name: string) {
  return screen.getByRole("button", {
    name,
  });
}

function expectVisiblePages(
  pages: number[],
) {
  const buttons = screen.getAllByRole(
    "button",
    {
      name: /^Page \d+$/,
    },
  );

  expect(
    buttons.map((button) =>
      Number(button.textContent),
    ),
  ).toEqual(pages);
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ======================================
// BASIC RENDERING
// ======================================

describe("RestaurantPagination rendering", () => {
  it("should render accessible pagination navigation", () => {
    renderPagination();

    expect(
      screen.getByRole("navigation", {
        name: "Restaurant pagination",
      }),
    ).toBeInTheDocument();
  });

  it("should return no content for zero restaurants", () => {
    const { container } = renderPagination(
      createPagination(1, 0),
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("should display the first page results range", () => {
    renderPagination();

    expect(
      screen.getByText("Showing", {
        exact: false,
      }),
    ).toHaveTextContent(
      "Showing 1 to 10 of 100 restaurants",
    );
  });

  it("should display the correct middle page results range", () => {
    renderPagination(
      createPagination(5),
    );

    expect(
      screen.getByText("Showing", {
        exact: false,
      }),
    ).toHaveTextContent(
      "Showing 41 to 50 of 100 restaurants",
    );
  });

  it("should limit the final page range to the total results", () => {
    renderPagination(
      createPagination(10, 95),
    );

    expect(
      screen.getByText("Showing", {
        exact: false,
      }),
    ).toHaveTextContent(
      "Showing 91 to 95 of 95 restaurants",
    );
  });

  it("should display the current page information", () => {
    renderPagination(
      createPagination(3),
    );

    expect(
      screen.getByText("Page 3 of 10"),
    ).toBeInTheDocument();
  });

  it("should handle a single restaurant", () => {
    renderPagination(
      createPagination(1, 1),
    );

    expect(
      screen.getByText("Showing", {
        exact: false,
      }),
    ).toHaveTextContent(
      "Showing 1 to 1 of 1 restaurants",
    );

    expectVisiblePages([1]);
  });
});

// ======================================
// PAGE NUMBER GENERATION
// ======================================

describe("RestaurantPagination page numbers", () => {
  it("should show a maximum of five page numbers", () => {
    renderPagination();

    expectVisiblePages([1, 2, 3, 4, 5]);
  });

  it("should center page numbers around the current page", () => {
    renderPagination(
      createPagination(5),
    );

    expectVisiblePages([3, 4, 5, 6, 7]);
  });

  it("should adjust page numbers near the last page", () => {
    renderPagination(
      createPagination(9),
    );

    expectVisiblePages([6, 7, 8, 9, 10]);
  });

  it("should display the last five pages on the final page", () => {
    renderPagination(
      createPagination(10),
    );

    expectVisiblePages([6, 7, 8, 9, 10]);
  });

  it("should display all pages when fewer than five exist", () => {
    renderPagination(
      createPagination(2, 30),
    );

    expectVisiblePages([1, 2, 3]);
  });

  it("should identify the current page accessibly", () => {
    renderPagination(
      createPagination(3),
    );

    expect(pageButton(3)).toHaveAttribute(
      "aria-current",
      "page",
    );

    expect(pageButton(2))
      .not.toHaveAttribute("aria-current");
  });

  it("should mark only one page as current", () => {
    renderPagination(
      createPagination(3),
    );

    const activeButtons =
      screen.getAllByRole("button", {
        current: "page",
      });

    expect(activeButtons).toHaveLength(1);
  });
});

// ======================================
// PAGE NAVIGATION
// ======================================

describe("RestaurantPagination interactions", () => {
  it("should navigate to the next page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(3),
    );

    await user.click(
      navigationButton("Next page"),
    );

    expect(onPageChange)
      .toHaveBeenCalledExactlyOnceWith(4);
  });

  it("should navigate to the previous page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(3),
    );

    await user.click(
      navigationButton("Previous page"),
    );

    expect(onPageChange)
      .toHaveBeenCalledExactlyOnceWith(2);
  });

  it("should navigate to the first page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(5),
    );

    await user.click(
      navigationButton("First page"),
    );

    expect(onPageChange)
      .toHaveBeenCalledExactlyOnceWith(1);
  });

  it("should navigate to the last page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(5),
    );

    await user.click(
      navigationButton("Last page"),
    );

    expect(onPageChange)
      .toHaveBeenCalledExactlyOnceWith(10);
  });

  it("should navigate to a selected page number", async () => {
    const user = userEvent.setup();

    renderPagination();

    await user.click(pageButton(4));

    expect(onPageChange)
      .toHaveBeenCalledExactlyOnceWith(4);
  });

  it("should ignore selection of the current page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(3),
    );

    await user.click(pageButton(3));

    expect(onPageChange)
      .not.toHaveBeenCalled();
  });

  it("should update pagination when props change", () => {
    const { rerender } = renderPagination();

    rerender(
      <RestaurantPagination
        pagination={createPagination(6)}
        onPageChange={onPageChange}
      />,
    );

    expectVisiblePages([4, 5, 6, 7, 8]);

    expect(pageButton(6)).toHaveAttribute(
      "aria-current",
      "page",
    );

    expect(
      screen.getByText("Page 6 of 10"),
    ).toBeInTheDocument();
  });
});

// ======================================
// PAGINATION BOUNDARIES
// ======================================

describe("RestaurantPagination boundaries", () => {
  it("should disable first and previous buttons on page one", () => {
    renderPagination();

    expect(
      navigationButton("First page"),
    ).toBeDisabled();

    expect(
      navigationButton("Previous page"),
    ).toBeDisabled();
  });

  it("should enable next and last buttons on page one", () => {
    renderPagination();

    expect(
      navigationButton("Next page"),
    ).toBeEnabled();

    expect(
      navigationButton("Last page"),
    ).toBeEnabled();
  });

  it("should disable next and last buttons on the final page", () => {
    renderPagination(
      createPagination(10),
    );

    expect(
      navigationButton("Next page"),
    ).toBeDisabled();

    expect(
      navigationButton("Last page"),
    ).toBeDisabled();
  });

  it("should enable first and previous buttons on the final page", () => {
    renderPagination(
      createPagination(10),
    );

    expect(
      navigationButton("First page"),
    ).toBeEnabled();

    expect(
      navigationButton("Previous page"),
    ).toBeEnabled();
  });

  it("should disable all directional controls for a single page", () => {
    renderPagination(
      createPagination(1, 5),
    );

    for (const name of [
      "First page",
      "Previous page",
      "Next page",
      "Last page",
    ]) {
      expect(
        navigationButton(name),
      ).toBeDisabled();
    }
  });

  it("should prevent navigation below page one", async () => {
    const user = userEvent.setup();

    renderPagination();

    await user.click(
      navigationButton("Previous page"),
    );

    expect(onPageChange)
      .not.toHaveBeenCalled();
  });

  it("should prevent navigation beyond the last page", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(10),
    );

    await user.click(
      navigationButton("Next page"),
    );

    expect(onPageChange)
      .not.toHaveBeenCalled();
  });

  it("should reject out-of-range navigation even with inconsistent flags", async () => {
    const user = userEvent.setup();

    renderPagination({
      ...createPagination(1),
      hasPreviousPage: true,
    });

    await user.click(
      navigationButton("Previous page"),
    );

    expect(onPageChange)
      .not.toHaveBeenCalled();
  });
});

// ======================================
// LOADING STATE
// ======================================

describe("RestaurantPagination loading", () => {
  it("should disable every pagination button during loading", () => {
    renderPagination(
      createPagination(5),
      true,
    );

    for (const button of screen.getAllByRole(
      "button",
    )) {
      expect(button).toBeDisabled();
    }
  });

  it("should prevent page changes during loading", async () => {
    const user = userEvent.setup();

    renderPagination(
      createPagination(5),
      true,
    );

    await user.click(pageButton(6));

    await user.click(
      navigationButton("Next page"),
    );

    expect(onPageChange)
      .not.toHaveBeenCalled();
  });

  it("should preserve results information during loading", () => {
    renderPagination(
      createPagination(5),
      true,
    );

    expect(
      screen.getByText("Page 5 of 10"),
    ).toBeInTheDocument();
  });

  it("should re-enable navigation when loading finishes", () => {
    const pagination = createPagination(5);

    const { rerender } = renderPagination(
      pagination,
      true,
    );

    rerender(
      <RestaurantPagination
        pagination={pagination}
        loading={false}
        onPageChange={onPageChange}
      />,
    );

    expect(pageButton(6)).toBeEnabled();

    expect(
      navigationButton("Next page"),
    ).toBeEnabled();
  });
});
