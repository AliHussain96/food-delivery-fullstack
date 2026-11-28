import type { Response } from "express";
import mongoose from "mongoose";

import Address from "../models/Address";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import {
  createAddressSchema,
  updateAddressSchema,
} from "../validators/addressSchemas";

// ======================================
// GET SAVED ADDRESSES
// GET /api/addresses
// ======================================

export async function getAddresses(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const addresses = await Address.find({
      userId: req.userId,
    }).sort({
      isDefault: -1,
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      data: addresses,
    });
  } catch (error) {
    console.error("Get addresses error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch addresses",
    });
  }
}

// ======================================
// CREATE ADDRESS
// POST /api/addresses
// ======================================

export async function createAddress(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    // Validate address details
    const result = createAddressSchema.safeParse(
      req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Please provide valid address details",
      });
      return;
    }

    const data = result.data;

    // Check existing saved addresses
    const existingCount =
      await Address.countDocuments({
        userId,
      });

    // First address becomes the default
    const address = new Address({
      ...data,
      userId,
      isDefault: existingCount === 0,
    });

    await address.save();

    res.status(201).json({
      success: true,
      message: "Address added successfully",
      data: address,
    });
  } catch (error) {
    console.error("Create address error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add address",
    });
  }
}

// ======================================
// UPDATE ADDRESS
// PATCH /api/addresses/:id
// ======================================

export async function updateAddress(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const id = req.params.id;

    if (
      typeof id !== "string" ||
      !mongoose.isValidObjectId(id)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid address ID",
      });
      return;
    }

    // Validate address details
    const result = updateAddressSchema.safeParse(
      req.body,
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Please provide valid address details",
      });
      return;
    }

    const data = result.data;

    // Update only the authenticated user's address
    const address = await Address.findOneAndUpdate(
      {
        _id: id,
        userId: req.userId,
      },
      {
        $set: data,
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!address) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Address updated successfully",
      data: address,
    });
  } catch (error) {
    console.error("Update address error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update address",
    });
  }
}

// ======================================
// DELETE ADDRESS
// DELETE /api/addresses/:id
// ======================================

export async function deleteAddress(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const id = req.params.id;

    if (
      typeof id !== "string" ||
      !mongoose.isValidObjectId(id)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid address ID",
      });
      return;
    }

    const address = await Address.findOne({
      _id: id,
      userId: req.userId,
    });

    if (!address) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    // Preserve existing default-address behavior
    if (address.isDefault) {
      const replacement = await Address.findOne({
        userId: req.userId,

        _id: {
          $ne: id,
        },
      }).sort({
        createdAt: -1,
      });

      // Remove the current default first
      await address.deleteOne();

      if (replacement) {
        await Address.updateOne(
          {
            _id: replacement._id,
            userId: req.userId,
          },
          {
            $set: {
              isDefault: true,
            },
          },
        );
      }
    } else {
      await address.deleteOne();
    }

    res.status(200).json({
      success: true,
      message: "Address deleted successfully",
    });
  } catch (error) {
    console.error("Delete address error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete address",
    });
  }
}

// ======================================
// SET DEFAULT ADDRESS
// PATCH /api/addresses/:id/default
// ======================================

export async function setDefaultAddress(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const id = req.params.id;

    if (
      typeof id !== "string" ||
      !mongoose.isValidObjectId(id)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid address ID",
      });
      return;
    }

    const address = await Address.findOne({
      _id: id,
      userId: req.userId,
    });

    if (!address) {
      res.status(404).json({
        success: false,
        message: "Address not found",
      });
      return;
    }

    if (!address.isDefault) {
      // Remove the previous default
      await Address.updateMany(
        {
          userId: req.userId,
          isDefault: true,
        },
        {
          $set: {
            isDefault: false,
          },
        },
      );

      // Assign the new default
      address.isDefault = true;

      await address.save();
    }

    res.status(200).json({
      success: true,
      message: "Default address updated",
      data: address,
    });
  } catch (error) {
    console.error("Set default address error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to set default address",
    });
  }
}
