export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "COD" | "RAZORPAY";

export type PaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded";

export interface OrderStatusHistory {
  status: OrderStatus;
  updatedAt: string;
  updatedBy?: string;
}

export interface Order {
  _id: string;
  userId: string;
  restaurantId?: string;

  // Customer details
  customerName: string;
  phone: string;
  address: string;

  // Ordered items
  items: OrderItem[];

  // Pricing details
  subtotal?: number;
  deliveryFee?: number;
  taxAmount?: number;
  totalAmount: number;

  // Payment details
  paymentMethod: string;
  paymentStatus?: PaymentStatus;

  razorpayOrderId?: string;
  razorpayPaymentId?: string;

  // Order status
  status: OrderStatus;

  // Delivery partner details
  deliveryPartnerId?: string;
  assignedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;

  // Tracking history
  statusHistory?: OrderStatusHistory[];

  createdAt: string;
  updatedAt: string;
}
