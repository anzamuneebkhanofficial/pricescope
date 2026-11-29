import { Router } from "express";
import { ScrapedItem } from "../models/ScrapedItem.js";
import { PriceHistory } from "../models/PriceHistory.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();
router.use(requireAuth);

function cleanDecimal(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "object" && val.$numberDecimal) return val.$numberDecimal;
  return val.toString();
}

// GET /api/v1/scraped-items - List user's scraped competitor items with pagination
router.get("/", async (req, res, next) => {
  try {
    const { competitorId, search, category, page = 1, limit = 20 } = req.query;
    const filter = { userId: req.user.id };

    if (competitorId) filter.competitorId = competitorId;
    if (category) filter.category = category;
    if (search) {
      filter.title = { $regex: String(search).trim(), $options: "i" };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [totalItems, raw] = await Promise.all([
      ScrapedItem.countDocuments(filter),
      ScrapedItem.find(filter)
        .populate("competitorId", "name domain websiteUrl")
        .sort({ scrapedAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    const items = raw.map((item) => ({
      ...item,
      price: cleanDecimal(item.price),
      originalPrice: cleanDecimal(item.originalPrice),
    }));

    res.json({
      success: true,
      data: items,
      pagination: {
        total: totalItems,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(totalItems / limitNum) || 1,
      },
      message: "Scraped competitor products retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/scraped-items/bulk-delete - Delete multiple items by ID (Strict ownership enforced)
router.post("/bulk-delete", async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "IDs array is required." },
      });
    }

    const result = await ScrapedItem.deleteMany({
      _id: { $in: ids },
      userId: req.user.id,
    });

    // Clean up corresponding price histories
    await PriceHistory.deleteMany({
      scrapedItemId: { $in: ids },
      userId: req.user.id,
    });

    res.json({
      success: true,
      data: { deletedCount: result.deletedCount },
      message: `Successfully deleted ${result.deletedCount} products.`,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/scraped-items/competitor/:competitorId - Delete all items for a competitor
router.delete("/competitor/:competitorId", async (req, res, next) => {
  try {
    const { competitorId } = req.params;
    const result = await ScrapedItem.deleteMany({
      competitorId,
      userId: req.user.id,
    });

    await PriceHistory.deleteMany({
      competitorId,
      userId: req.user.id,
    });

    res.json({
      success: true,
      data: { deletedCount: result.deletedCount },
      message: `Deleted all ${result.deletedCount} products for competitor.`,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/scraped-items/:id - Delete a single item
router.delete("/:id", async (req, res, next) => {
  try {
    const item = await ScrapedItem.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Item not found or unauthorized." },
      });
    }

    // Also delete price observations for this item
    await PriceHistory.deleteMany({ scrapedItemId: item._id, userId: req.user.id });

    res.json({
      success: true,
      message: "Scraped item and history removed successfully.",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
