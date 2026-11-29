import { Router } from "express";
import { Product } from "../models/Product.js";
import { Competitor } from "../models/Competitor.js";
import { PriceHistory } from "../models/PriceHistory.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { normalizeUrl, isDomainAllowed } from "../utils/urlValidator.js";

const router = Router();
router.use(requireAuth);

/**
 * Normalizes Decimal128 into safe display string
 */
function cleanPrice(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "object" && val.$numberDecimal) return val.$numberDecimal;
  return val.toString();
}

function normalizeProduct(p) {
  if (!p) return null;
  return {
    ...p,
    latestPrice: cleanPrice(p.latestPrice),
  };
}

// GET /api/v1/products - List current user's products
router.get("/", async (req, res, next) => {
  try {
    const { competitorId } = req.query;
    const filter = { userId: req.user.id };
    if (competitorId) {
      filter.competitorId = competitorId;
    }

    const rawProducts = await Product.find(filter)
      .populate("competitorId", "name domain websiteUrl")
      .sort({ createdAt: -1 })
      .lean();

    const products = rawProducts.map(normalizeProduct);

    res.json({
      success: true,
      data: products,
      message: "Products retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/products - Add product URL under a competitor
router.post("/", async (req, res, next) => {
  try {
    const { competitorId, sourceUrl, title } = req.body;

    if (!competitorId) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "competitorId is required." },
      });
    }

    if (!sourceUrl || typeof sourceUrl !== "string") {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "sourceUrl is required." },
      });
    }

    const competitor = await Competitor.findOne({ _id: competitorId, userId: req.user.id });
    if (!competitor) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Competitor not found or unauthorized." },
      });
    }

    let normalized;
    try {
      normalized = normalizeUrl(sourceUrl);
    } catch {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid product URL format." },
      });
    }

    if (!isDomainAllowed(normalized, competitor.domain)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "DOMAIN_MISMATCH",
          message: `Product URL domain must match competitor domain (${competitor.domain}).`,
        },
      });
    }

    const existing = await Product.findOne({ competitorId: competitor._id, normalizedUrl: normalized });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          code: "DUPLICATE_PRODUCT",
          message: "This product URL is already being monitored for this competitor.",
        },
      });
    }

    const product = await Product.create({
      userId: req.user.id,
      competitorId: competitor._id,
      sourceUrl: sourceUrl.trim(),
      normalizedUrl: normalized,
      title: title ? String(title).trim() : "Pending Scan",
    });

    res.status(201).json({
      success: true,
      data: normalizeProduct(product.toJSON()),
      message: "Product added to monitoring successfully.",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        error: { code: "DUPLICATE_PRODUCT", message: "Product already exists for this competitor." },
      });
    }
    next(error);
  }
});

// GET /api/v1/products/:id - Get one owned product
router.get("/:id", async (req, res, next) => {
  try {
    const raw = await Product.findOne({ _id: req.params.id, userId: req.user.id })
      .populate("competitorId", "name domain websiteUrl")
      .lean();

    if (!raw) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Product not found or unauthorized." },
      });
    }

    res.json({
      success: true,
      data: normalizeProduct(raw),
      message: "Product retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/products/:id - Update owned product
router.patch("/:id", async (req, res, next) => {
  try {
    const { title, isActive } = req.body;
    const updates = {};

    if (title !== undefined) updates.title = String(title).trim();
    if (isActive !== undefined) updates.isActive = Boolean(isActive);

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updates },
      { new: true }
    ).lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Product not found or unauthorized." },
      });
    }

    res.json({
      success: true,
      data: normalizeProduct(product),
      message: "Product updated successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/products/:id - Delete owned product
router.delete("/:id", async (req, res, next) => {
  try {
    const product = await Product.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!product) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Product not found or unauthorized." },
      });
    }

    await PriceHistory.deleteMany({ productId: product._id, userId: req.user.id });

    res.json({
      success: true,
      message: "Product and price history deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/products/:id/price-history - Get product price history
router.get("/:id/price-history", async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, userId: req.user.id });
    if (!product) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Product not found or unauthorized." },
      });
    }

    const rawHistory = await PriceHistory.find({ productId: product._id, userId: req.user.id })
      .sort({ observedAt: -1 })
      .limit(100)
      .lean();

    const history = rawHistory.map((h) => ({
      ...h,
      price: cleanPrice(h.price),
    }));

    res.json({
      success: true,
      data: history,
      message: "Price history retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/products/:id/export-csv - Export full price history as CSV
router.get("/:id/export-csv", async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!product) {
      return res.status(404).send("Product not found");
    }

    const history = await PriceHistory.find({ productId: product._id, userId: req.user.id })
      .sort({ observedAt: -1 })
      .lean();

    const csvRows = [
      ["Observed At", "Price", "Currency", "Availability", "Product Title", "Product URL"].join(","),
    ];

    for (const h of history) {
      const priceVal = cleanPrice(h.price) || "";
      const dateVal = h.observedAt ? new Date(h.observedAt).toISOString() : "";
      const safeTitle = `"${(product.title || "").replace(/"/g, '""')}"`;
      csvRows.push([dateVal, priceVal, h.currency || "USD", h.availability || "Unknown", safeTitle, product.sourceUrl].join(","));
    }

    const csvContent = csvRows.join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="product-price-history-${product._id}.csv"`);
    res.send(csvContent);
  } catch (error) {
    next(error);
  }
});

export default router;
