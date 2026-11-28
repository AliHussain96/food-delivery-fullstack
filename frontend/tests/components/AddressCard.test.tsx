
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

import AddressCard from
  "@/components/profile/AddressCard";

import type {
  SavedAddress,
} from "@/types/address";

const onEdit = vi.fn();

const onDelete = vi.fn();

const onSetDefault = vi.fn();

const address = {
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
  isDefault: false,
  createdAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:00:00.000Z",
} as SavedAddress;

function renderAddress(
  savedAddress = address,
  busy = false,
) {
  return render(
    <AddressCard
      address={savedAddress}
      busy={busy}
      onEdit={onEdit}
      onDelete={onDelete}
      onSetDefault={onSetDefault}
    />,
  );
}

function actionButton(name: string) {
  return screen.getByRole("button", {
    name,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ======================================
// ADDRESS DETAILS
// ======================================

describe("AddressCard rendering", () => {
  it("should render an address article", () => {
    renderAddress();

    expect(
      screen.getByRole("article"),
    ).toBeInTheDocument();
  });

  it("should display the address label", () => {
    renderAddress();

    expect(
      screen.getByRole("heading", {
        name: "Home",
      }),
    ).toBeInTheDocument();
  });

  it("should display the recipient name", () => {
    renderAddress();

    expect(
      screen.getByText(address.fullName),
    ).toBeInTheDocument();
  });

  it("should display the phone number", () => {
    renderAddress();

    expect(
      screen.getByText(address.phone),
    ).toBeInTheDocument();
  });

  it("should display the street address", () => {
    renderAddress();

    expect(
      screen.getByText(address.addressLine),
    ).toBeInTheDocument();
  });

  it("should display city, state and pincode", () => {
    renderAddress();

    expect(
      screen.getByText(
        "Udaipur, Rajasthan - 313001",
      ),
    ).toBeInTheDocument();
  });

  it("should support multiline address details", () => {
    renderAddress({
      ...address,
      addressLine:
        "123 Test Street\nSecond Floor",
    });

    expect(
      screen.getByText(
        /123 Test Street\s+Second Floor/,
      ),
    ).toHaveClass("whitespace-pre-wrap");
  });

  it("should update address details when props change", () => {
    const { rerender } = renderAddress();

    rerender(
      <AddressCard
        address={{
          ...address,
          label: "Work",
          fullName: "Updated Customer",
        }}
        busy={false}
        onEdit={onEdit}
        onDelete={onDelete}
        onSetDefault={onSetDefault}
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Work",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Updated Customer"),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Test Customer"),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// DEFAULT ADDRESS
// ======================================

describe("AddressCard default address", () => {
  it("should display a default address indicator", () => {
    renderAddress({
      ...address,
      isDefault: true,
    });

    expect(
      screen.getByText("Default", {
        exact: true,
      }),
    ).toBeInTheDocument();
  });

  it("should hide the default indicator for non-default addresses", () => {
    renderAddress();

    expect(
      screen.queryByText("Default", {
        exact: true,
      }),
    ).not.toBeInTheDocument();
  });

  it("should display Set Default for non-default addresses", () => {
    renderAddress();

    expect(
      actionButton("Set Default"),
    ).toBeEnabled();
  });

  it("should hide Set Default for the current default address", () => {
    renderAddress({
      ...address,
      isDefault: true,
    });

    expect(
      screen.queryByRole("button", {
        name: "Set Default",
      }),
    ).not.toBeInTheDocument();
  });

  it("should update the default indicator when props change", () => {
    const { rerender } = renderAddress();

    rerender(
      <AddressCard
        address={{
          ...address,
          isDefault: true,
        }}
        busy={false}
        onEdit={onEdit}
        onDelete={onDelete}
        onSetDefault={onSetDefault}
      />,
    );

    expect(
      screen.getByText("Default", {
        exact: true,
      }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Set Default",
      }),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// ADDRESS INTERACTIONS
// ======================================

describe("AddressCard interactions", () => {
  it("should display an enabled Edit button", () => {
    renderAddress();

    expect(
      actionButton("Edit"),
    ).toBeEnabled();
  });

  it("should display an enabled Delete button", () => {
    renderAddress();

    expect(
      actionButton("Delete"),
    ).toBeEnabled();
  });

  it("should pass the complete address to the edit callback", async () => {
    const user = userEvent.setup();

    renderAddress();

    await user.click(actionButton("Edit"));

    expect(onEdit)
      .toHaveBeenCalledExactlyOnceWith(
        address,
      );

    expect(onDelete)
      .not.toHaveBeenCalled();

    expect(onSetDefault)
      .not.toHaveBeenCalled();
  });

  it("should pass the correct address ID to the delete callback", async () => {
    const user = userEvent.setup();

    renderAddress();

    await user.click(actionButton("Delete"));

    expect(onDelete)
      .toHaveBeenCalledExactlyOnceWith(
        address._id,
      );

    expect(onEdit)
      .not.toHaveBeenCalled();

    expect(onSetDefault)
      .not.toHaveBeenCalled();
  });

  it("should pass the correct ID to the set default callback", async () => {
    const user = userEvent.setup();

    renderAddress();

    await user.click(
      actionButton("Set Default"),
    );

    expect(onSetDefault)
      .toHaveBeenCalledExactlyOnceWith(
        address._id,
      );

    expect(onEdit)
      .not.toHaveBeenCalled();

    expect(onDelete)
      .not.toHaveBeenCalled();
  });

  it("should allow editing the default address", async () => {
    const user = userEvent.setup();

    const defaultAddress = {
      ...address,
      isDefault: true,
    };

    renderAddress(defaultAddress);

    await user.click(actionButton("Edit"));

    expect(onEdit)
      .toHaveBeenCalledExactlyOnceWith(
        defaultAddress,
      );
  });

  it("should forward deletion of the default address", async () => {
    const user = userEvent.setup();

    renderAddress({
      ...address,
      isDefault: true,
    });

    await user.click(actionButton("Delete"));

    expect(onDelete)
      .toHaveBeenCalledExactlyOnceWith(
        address._id,
      );
  });
});

// ======================================
// BUSY STATE
// ======================================

describe("AddressCard busy state", () => {
  it.each([
    "Edit",
    "Delete",
    "Set Default",
  ])(
    "should disable %s while busy",
    (name) => {
      renderAddress(address, true);

      expect(
        actionButton(name),
      ).toBeDisabled();
    },
  );

  it("should prevent all actions while busy", async () => {
    const user = userEvent.setup();

    renderAddress(address, true);

    await user.click(actionButton("Edit"));

    await user.click(actionButton("Delete"));

    await user.click(
      actionButton("Set Default"),
    );

    expect(onEdit)
      .not.toHaveBeenCalled();

    expect(onDelete)
      .not.toHaveBeenCalled();

    expect(onSetDefault)
      .not.toHaveBeenCalled();
  });

  it("should disable default address actions while busy", () => {
    renderAddress(
      {
        ...address,
        isDefault: true,
      },
      true,
    );

    expect(actionButton("Edit"))
      .toBeDisabled();

    expect(actionButton("Delete"))
      .toBeDisabled();
  });

  it("should preserve address information while busy", () => {
    renderAddress(address, true);

    expect(
      screen.getByText(address.fullName),
    ).toBeInTheDocument();

    expect(
      screen.getByText(address.addressLine),
    ).toBeInTheDocument();
  });

  it("should re-enable actions when busy state finishes", () => {
    const { rerender } = renderAddress(
      address,
      true,
    );

    rerender(
      <AddressCard
        address={address}
        busy={false}
        onEdit={onEdit}
        onDelete={onDelete}
        onSetDefault={onSetDefault}
      />,
    );

    expect(actionButton("Edit"))
      .toBeEnabled();

    expect(actionButton("Delete"))
      .toBeEnabled();

    expect(actionButton("Set Default"))
      .toBeEnabled();
  });
});
