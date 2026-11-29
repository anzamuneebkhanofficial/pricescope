import { Router } from "express";
import { Scan } from "../models/Scan.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { executeScan } from "../services/scan/scan.service.js";

const router = Router();
router.use(requireAuth);

// GET /api/v1/scans - List user's scans
router.get("/", async (req, res, next) => {
  try {
    // Detect and mark interrupted/stale scans (> 2 minutes in running status)
    // Note: Scan service has a 28-second timeout, so 2 minutes is appropriate for scan cleanup
    const staleThreshold = new Date(Date.now() - 2 * 60 * 1000);
    await Scan.updateMany(
      { userId: req.user.id, status: "running", startedAt: { $lt: staleThreshold } },
      { $set: { status: "failed", errorSummary: "Scan interrupted by serverless timeout or worker crash." } }
    );

    const scans = await Scan.find({ userId: req.user.id })
      .populate("requestedProductIds", "title sourceUrl normalizedUrl latestPrice currency")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: scans,
      message: "Scans retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/scans - Start manual scan
router.post("/", async (req, res, next) => {
  try {
    const { productIds } = req.body;

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "productIds must be a non-empty array of product IDs." },
      });
    }

    const scanRecord = await executeScan({
      userId: req.user.id,
      productIds,
    });

    res.status(201).json({
      success: true,
      data: scanRecord,
      message: `Scan finished with status: ${scanRecord.status}`,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/scans/:id - Get one owned scan
router.get("/:id", async (req, res, next) => {
  try {
    const scan = await Scan.findOne({ _id: req.params.id, userId: req.user.id })
      .populate("requestedProductIds", "title sourceUrl normalizedUrl latestPrice currency")
      .populate("results.productId", "title sourceUrl normalizedUrl")
      .lean();

    if (!scan) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Scan not found or unauthorized." },
      });
    }

    res.json({
      success: true,
      data: scan,
      message: "Scan retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
