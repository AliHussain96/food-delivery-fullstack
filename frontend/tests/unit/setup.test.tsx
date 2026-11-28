import {
  describe,
  expect,
  it,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { useState } from "react";

function TestCounter() {
  const [count, setCount] = useState(0);

  return (
    <div>
      <h1>FoodNest Testing</h1>

      <p>Count: {count}</p>

      <button
        onClick={() => setCount((value) => value + 1)}
      >
        Increment
      </button>
    </div>
  );
}

describe("Frontend testing environment", () => {
  it("should render a React component", () => {
    render(<TestCounter />);

    expect(
      screen.getByRole("heading", {
        name: "FoodNest Testing",
      }),
    ).toBeInTheDocument();
  });

  it("should handle user interactions", async () => {
    const user = userEvent.setup();

    render(<TestCounter />);

    await user.click(
      screen.getByRole("button", {
        name: "Increment",
      }),
    );

    expect(
      screen.getByText("Count: 1"),
    ).toBeInTheDocument();
  });

  it("should support local storage", () => {
    localStorage.setItem(
      "foodnest-test",
      "success",
    );

    expect(
      localStorage.getItem("foodnest-test"),
    ).toBe("success");
  });
});
