
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import SavedAddressSelector from "@/components/checkout/SavedAddressSelector";

import type { SavedAddress } from "@/types/address";

const onSelect = vi.fn();

const homeAddress = {
  _id: "507f1f77bcf86cd799439011",
  userId: "507f1f77bcf86cd799439012",
  label: "Home",
  fullName: "Test Customer",
  phone: "9876543210",
  addressLine: "123 Test Street",
  area: "Hiran Magri",
  city: "Udaipur",
  state: "Rajasthan",
  pincode: "313001",
  isDefault: true,
  createdAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:00:00.000Z",
} as SavedAddress;

const officeAddress: SavedAddress = {
  ...homeAddress,
  _id: "507f1f77bcf86cd799439013",
  label: "Work",
  addressLine: "456 Office Street",
  isDefault: false,
};

const addresses = [homeAddress, officeAddress];

beforeEach(() => {
  vi.clearAllMocks();
});

function renderSelector(
  selectedId = homeAddress._id,
  disabled = false,
  savedAddresses = addresses,
) {
  return render(
    <SavedAddressSelector
      addresses={savedAddresses}
      selectedId={selectedId}
      onSelect={onSelect}
      disabled={disabled}
    />,
  );
}

function homeRadio() {
  return screen.getByRole("radio", { name: /Home/ });
}

function officeRadio() {
  return screen.getByRole("radio", { name: /Work/ });
}

describe("SavedAddressSelector rendering", () => {
  it("displays an empty address message", () => {
    renderSelector("", false, []);

    expect(screen.getByText("You have no saved addresses yet."))
      .toBeInTheDocument();

    expect(screen.queryByRole("radio"))
      .not.toBeInTheDocument();
  });

  it("renders all saved addresses", () => {
    renderSelector();

    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("displays address labels", () => {
    renderSelector();

    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("Work")).toBeInTheDocument();
  });

  it("displays recipient names", () => {
    renderSelector();

    expect(screen.getAllByText("Test Customer")).toHaveLength(2);
  });

  it("displays mobile numbers", () => {
    renderSelector();

    expect(screen.getAllByText("9876543210")).toHaveLength(2);
  });

  it("displays street addresses", () => {
    renderSelector();

    expect(screen.getByText("123 Test Street")).toBeInTheDocument();
    expect(screen.getByText("456 Office Street")).toBeInTheDocument();
  });

  it("displays city, state and pincode", () => {
    renderSelector();

    expect(
      screen.getAllByText("Udaipur, Rajasthan - 313001"),
    ).toHaveLength(2);
  });

  it("displays the default address indicator", () => {
    renderSelector();

    expect(screen.getByText("Default")).toBeInTheDocument();
  });
});

describe("SavedAddressSelector selection", () => {
  it("checks the selected address", () => {
    renderSelector();

    expect(homeRadio()).toBeChecked();
    expect(officeRadio()).not.toBeChecked();
  });

  it("supports selecting a non-default address", () => {
    renderSelector(officeAddress._id);

    expect(officeRadio()).toBeChecked();
    expect(homeRadio()).not.toBeChecked();
  });

  it("supports an empty selection", () => {
    renderSelector("");

    expect(homeRadio()).not.toBeChecked();
    expect(officeRadio()).not.toBeChecked();
  });

  it("supports an unknown selected ID", () => {
    renderSelector("unknown-address");

    expect(homeRadio()).not.toBeChecked();
    expect(officeRadio()).not.toBeChecked();
  });

  it("passes the selected address ID to the callback", async () => {
    renderSelector();

    await userEvent.setup().click(officeRadio());

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      officeAddress._id,
    );
  });

  it("supports selecting an address by clicking its label", async () => {
    renderSelector();

    await userEvent.setup().click(screen.getByText("Work"));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      officeAddress._id,
    );
  });

  it("updates the selection when props change", () => {
    const { rerender } = renderSelector();

    rerender(
      <SavedAddressSelector
        addresses={addresses}
        selectedId={officeAddress._id}
        onSelect={onSelect}
      />,
    );

    expect(officeRadio()).toBeChecked();
    expect(homeRadio()).not.toBeChecked();
  });
});

describe("SavedAddressSelector disabled state", () => {
  it("enables address selection by default", () => {
    renderSelector();

    expect(homeRadio()).toBeEnabled();
    expect(officeRadio()).toBeEnabled();
  });

  it("disables all addresses when disabled", () => {
    renderSelector(homeAddress._id, true);

    expect(homeRadio()).toBeDisabled();
    expect(officeRadio()).toBeDisabled();
  });

  it("prevents selection while disabled", async () => {
    renderSelector(homeAddress._id, true);

    await userEvent.setup().click(officeRadio());

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("preserves the selected address while disabled", () => {
    renderSelector(homeAddress._id, true);

    expect(homeRadio()).toBeChecked();
  });

  it("re-enables selection when disabled changes", () => {
    const { rerender } = renderSelector(homeAddress._id, true);

    rerender(
      <SavedAddressSelector
        addresses={addresses}
        selectedId={homeAddress._id}
        onSelect={onSelect}
        disabled={false}
      />,
    );

    expect(homeRadio()).toBeEnabled();
    expect(officeRadio()).toBeEnabled();
  });
});
