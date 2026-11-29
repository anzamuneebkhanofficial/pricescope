import { Router } from "express";
import { Competitor } from "../models/Competitor.js";
import { Product } from "../models/Product.js";
import { ScrapedItem } from "../models/ScrapedItem.js";
import { PriceHistory } from "../models/PriceHistory.js";
import { ScrapingTask } from "../models/ScrapingTask.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { extractDomain, normalizeUrl } from "../utils/urlValidator.js";

const router = Router();
router.use(requireAuth);

// GET /api/v1/competitors - List competitors owned by user
router.get("/", async (req, res, next) => {
  try {
    const competitors = await Competitor.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json({
      success: true,
      data: competitors,
      message: "Competitors retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/competitors - Create competitor
router.post("/", async (req, res, next) => {
  try {
    const { name, websiteUrl, notes } = req.body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Competitor name is required." },
      });
    }

    if (!websiteUrl || typeof websiteUrl !== "string") {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Competitor websiteUrl is required." },
      });
    }

    let domain;
    try {
      domain = extractDomain(websiteUrl);
    } catch {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid competitor website URL format." },
      });
    }

    const competitor = await Competitor.create({
      userId: req.user.id,
      name: name.trim(),
      websiteUrl: normalizeUrl(websiteUrl),
      domain,
      notes: notes ? String(notes).trim() : "",
    });

    res.status(201).json({
      success: true,
      data: competitor,
      message: "Competitor created successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/competitors/:id - Get one owned competitor
router.get("/:id", async (req, res, next) => {
  try {
    const competitor = await Competitor.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!competitor) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Competitor not found or unauthorized." },
      });
    }

    const products = await Product.find({ competitorId: competitor._id, userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      data: {
        ...competitor,
        products,
      },
      message: "Competitor details retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/competitors/:id - Update owned competitor
router.patch("/:id", async (req, res, next) => {
  try {
    const { name, websiteUrl, notes } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length === 0) {
        return res.status(400).json({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "Name cannot be empty." },
        });
      }
      updates.name = name.trim();
    }

    if (websiteUrl !== undefined) {
      try {
        updates.domain = extractDomain(websiteUrl);
        updates.websiteUrl = normalizeUrl(websiteUrl);
      } catch {
        return res.status(400).json({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "Invalid website URL format." },
        });
      }
    }

    if (notes !== undefined) {
      updates.notes = String(notes).trim();
    }

    const competitor = await Competitor.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: updates },
      { new: true }
    );

    if (!competitor) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Competitor not found or unauthorized." },
      });
    }

    res.json({
      success: true,
      data: competitor,
      message: "Competitor updated successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/competitors/:id - Delete owned competitor and associated products
router.delete("/:id", async (req, res, next) => {
  try {
    const competitor = await Competitor.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!competitor) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Competitor not found or unauthorized." },
      });
    }

    // Cascade delete products, scraped items, price history, and tasks owned by this competitor
    await Promise.all([
      Product.deleteMany({ competitorId: competitor._id, userId: req.user.id }),
      ScrapedItem.deleteMany({ competitorId: competitor._id, userId: req.user.id }),
      PriceHistory.deleteMany({ competitorId: competitor._id, userId: req.user.id }),
      ScrapingTask.deleteMany({ competitorId: competitor._id, userId: req.user.id }),
    ]);

    res.json({
      success: true,
      message: "Competitor and its monitored products removed successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/competitors/:id/export-csv - Export all monitored products under this competitor as CSV
router.get("/:id/export-csv", async (req, res, next) => {
  try {
    const competitor = await Competitor.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!competitor) {
      return res.status(404).send("Competitor not found");
    }

    const products = await Product.find({ competitorId: competitor._id, userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    const csvRows = [
      ["Title", "Observed Price", "Currency", "Availability", "Last Checked At", "Product URL", "Competitor Domain"].join(","),
    ];

    for (const p of products) {
      let priceVal = "";
      if (p.latestPrice) {
        priceVal = typeof p.latestPrice === "object" && p.latestPrice.$numberDecimal ? p.latestPrice.$numberDecimal : p.latestPrice.toString();
      }
      const dateVal = p.lastCheckedAt ? new Date(p.lastCheckedAt).toISOString() : "Never";
      const safeTitle = `"${(p.title || "").replace(/"/g, '""')}"`;
      csvRows.push([safeTitle, priceVal, p.currency || "USD", p.availability || "Unknown", dateVal, p.sourceUrl, competitor.domain].join(","));
    }

    const csvContent = csvRows.join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="competitor-${competitor.domain}-products.csv"`);
    res.send(csvContent);
  } catch (error) {
    next(error);
  }
});

export default router;
