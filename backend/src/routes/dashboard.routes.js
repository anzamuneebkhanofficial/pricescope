import { Router } from "express";
import { Competitor } from "../models/Competitor.js";
import { ScrapedItem } from "../models/ScrapedItem.js";
import { ScrapingTask } from "../models/ScrapingTask.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { markStaleTasksInterrupted } from "../services/scraper/taskRunner.js";

const router = Router();
router.use(requireAuth);

// GET /api/v1/dashboard/stats - Real dashboard statistics
router.get("/stats", async (req, res, next) => {
  try {
    const userId = req.user.id;

    await markStaleTasksInterrupted(userId);

    const [totalCompetitors, totalScrapedItems, latestTask, recentItems] = await Promise.all([
      Competitor.countDocuments({ userId }),
      ScrapedItem.countDocuments({ userId }),
      ScrapingTask.findOne({ userId })
        .populate("competitorId", "name domain")
        .sort({ createdAt: -1 })
        .lean(),
      ScrapedItem.find({ userId })
        .populate("competitorId", "name domain")
        .sort({ scrapedAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const formattedRecent = recentItems.map((item) => ({
      ...item,
      price: item.price
        ? typeof item.price === "object" && item.price.$numberDecimal
          ? item.price.$numberDecimal
          : item.price.toString()
        : null,
    }));

    res.json({
      success: true,
      data: {
        totalCompetitors,
        totalScrapedItems,
        latestTask,
        recentItems: formattedRecent,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
