import { Response } from "express";
import mongoose from "mongoose";
import MenuItem from "../models/MenuItem";
import Restaurant from "../models/Restaurant";
import Address from "../models/Address";
import { AuthRequest } from "../middleware/authMiddleware";
import { isDeliveryAvailable } from "../utils/deliveryAvailability";
import { calculateOrderTotal } from "../utils/calculateOrderTotal";

// POST /api/orders/preview - returns a quote, DOES NOT create an order.
export async function previewOrderPrice(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: "Please log in." });
      return;
    }

    const { items, addressId, city, area } = req.body ?? {};
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      res.status(400).json({ success: false, message: "Invalid cart." });
      return;
    }
    const quantities = new Map<string, number>();
    for (const item of items) {
      if (!item || typeof item.menuItemId !== "string" ||
          !mongoose.isValidObjectId(item.menuItemId) ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        res.status(400).json({ success: false, message: "Invalid cart items." });
        return;
      }
      const id = String(new mongoose.Types.ObjectId(item.menuItemId));
      const quantity = (quantities.get(id) ?? 0) + item.quantity;
      if (quantity > 100) {
        res.status(400).json({ success: false, message: "Maximum quantity is 100 per item." });
        return;
      }
      quantities.set(id, quantity);
    }

    const menuItems = await MenuItem.find({
      _id: { $in: [...quantities.keys()] }, isAvailable: true,
    });
    if (menuItems.length !== quantities.size) {
      res.status(400).json({ success: false, message: "Some menu items are unavailable." });
      return;
    }
    const restaurantIds = [...new Set(menuItems.map((item) => String(item.restaurantId)))];
    if (restaurantIds.length !== 1) {
      res.status(400).json({ success: false, message: "Order from one restaurant at a time." });
      return;
    }
    const restaurant = await Restaurant.findById(restaurantIds[0]);
    if (!restaurant) {
      res.status(404).json({ success: false, message: "Restaurant not found." });
      return;
    }

    let deliveryCity = "";
    let deliveryArea = "";
    if (addressId !== undefined && addressId !== null) {
      if (typeof addressId !== "string" || !mongoose.isValidObjectId(addressId)) {
        res.status(400).json({ success: false, message: "Invalid saved address." });
        return;
      }
      const savedAddress = await Address.findOne({ _id: addressId, userId });
      if (!savedAddress) {
        res.status(404).json({ success: false, message: "Saved address not found." });
        return;
      }
      deliveryCity = savedAddress.city.trim();
      deliveryArea = savedAddress.area?.trim() ?? "";
    } else {
      if (typeof city !== "string" || !city.trim() || city.trim().length > 100 ||
          typeof area !== "string" || !area.trim() || area.trim().length > 100) {
        res.status(400).json({ success: false, message: "Select a valid city and area." });
        return;
      }
      deliveryCity = city.trim();
      deliveryArea = area.trim();
    }
    if (!isDeliveryAvailable(restaurant, { city: deliveryCity, area: deliveryArea })) {
      res.status(422).json({ success: false, message: "Restaurant does not deliver to this location." });
      return;
    }

    const subtotal = menuItems.reduce((sum, item) =>
      sum + item.price * quantities.get(String(item._id))!, 0);
    const taxRate = Number(process.env.FOOD_TAX_RATE ?? "0");
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 1) {
      res.status(500).json({ success: false, message: "Pricing configuration unavailable." });
      return;
    }
    const pricing = calculateOrderTotal(subtotal, taxRate);
    res.status(200).json({ success: true, data: pricing });
  } catch (error) {
    console.error("Order price preview error:", error);
    res.status(500).json({ success: false, message: "Could not calculate order price." });
  }
}
