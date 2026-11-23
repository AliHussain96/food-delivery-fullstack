export interface OrderPricing {
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;
}

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateOrderTotal(
  subtotal: number,
  taxRate = 0,
): OrderPricing {
  if (
    !Number.isFinite(subtotal) ||
    subtotal < 0 ||
    !Number.isFinite(taxRate) ||
    taxRate < 0 ||
    taxRate > 1
  ) {
    throw new Error("Invalid order pricing inputs");
  }

  const foodSubtotal = roundMoney(subtotal);
  const deliveryFee =
    foodSubtotal >= 500 ? 0 : foodSubtotal >= 200 ? 25 : 40;
  const taxAmount = roundMoney(foodSubtotal * taxRate);

  return {
    subtotal: foodSubtotal,
    deliveryFee,
    taxAmount,
    totalAmount: roundMoney(foodSubtotal + deliveryFee + taxAmount),
  };
}
