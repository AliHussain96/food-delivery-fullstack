import mongoose, { Schema, Document } from "mongoose";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface IOrderStatusHistory {
  status: OrderStatus;
  updatedAt: Date;
  updatedBy?: mongoose.Types.ObjectId;
}

export interface IOrder extends Document {
  userId: mongoose.Types.ObjectId;
  customerName: string;
  phone: string;
  address: string;

  items: {
    menuItemId: mongoose.Types.ObjectId;
    name: string;
    price: number;
    quantity: number;
  }[];

  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;

  paymentMethod: "COD" | "RAZORPAY";
  paymentStatus: "pending" | "paid" | "failed" | "refunded";

  razorpayOrderId?: string;
  razorpayPaymentId?: string;

  status: OrderStatus;

  restaurantId?: mongoose.Types.ObjectId;

  // Delivery partner assignment
  deliveryPartnerId?: mongoose.Types.ObjectId;
  assignedAt?: Date;
  pickedUpAt?: Date;
  deliveredAt?: Date;

  // Order tracking history
  statusHistory: IOrderStatusHistory[];

  createdAt: Date;
  updatedAt: Date;
}

const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

const statusHistorySchema = new Schema<IOrderStatusHistory>(
  {
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
    },

    updatedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },

    items: [
      {
        menuItemId: {
          type: Schema.Types.ObjectId,
          ref: "MenuItem",
          required: true,
        },

        name: {
          type: String,
          required: true,
        },

        price: {
          type: Number,
          required: true,
          min: 0,
        },

        quantity: {
          type: Number,
          required: true,
          min: 1,
        },
      },
    ],

    // Existing pricing fields
    subtotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    deliveryFee: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    taxAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Existing payment fields
    paymentMethod: {
      type: String,
      enum: ["COD", "RAZORPAY"],
      default: "COD",
      required: true,
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      required: true,
    },

    razorpayOrderId: {
      type: String,
    },

    razorpayPaymentId: {
      type: String,
    },

    // Updated order status
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
      required: true,
    },

    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
      index: true,
    },

    // Delivery partner
    deliveryPartnerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    assignedAt: {
      type: Date,
    },

    pickedUpAt: {
      type: Date,
    },

    deliveredAt: {
      type: Date,
    },

    // Order tracking timeline
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Initialize history for newly created orders
orderSchema.pre("save", function () {
  if (this.isNew && this.statusHistory.length === 0) {
    this.statusHistory.push({
      status: this.status,
      updatedAt: new Date(),
      updatedBy: this.userId,
    });
  }
});

// Existing restaurant index
orderSchema.index({
  restaurantId: 1,
  createdAt: -1,
});

// Delivery partner order lookup
orderSchema.index({
  deliveryPartnerId: 1,
  status: 1,
  createdAt: -1,
});

// Existing Razorpay indexes
orderSchema.index(
  { razorpayOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayOrderId: { $type: "string" },
    },
  }
);

orderSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: "string" },
    },
  }
);

// NEW INDEX 1 — Customer order history
// Customer order pagination
orderSchema.index({
  userId: 1,
  createdAt: -1,
  _id: -1,
});

// NEW INDEX 2 — Admin order listing
orderSchema.index({
  createdAt: -1,
});

// NEW INDEX 3 — Status-based analytics
orderSchema.index({
  status: 1,
  updatedAt: -1,
});

const Order =
  (mongoose.models.Order as mongoose.Model<IOrder> | undefined) ??
  mongoose.model<IOrder>("Order", orderSchema);

export default Order;
