import { Router } from "express";
import { ScrapingTask } from "../models/ScrapingTask.js";
import { Competitor } from "../models/Competitor.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  launchTaskInBackground,
  markStaleTasksInterrupted,
} from "../services/scraper/taskRunner.js";
import { assertSafeUrl, isDomainAllowed, normalizeUrl } from "../utils/urlValidator.js";

const router = Router();
router.use(requireAuth);

// GET /api/v1/tasks - List user's scraping tasks
router.get("/", async (req, res, next) => {
  try {
    await markStaleTasksInterrupted(req.user.id);

    const tasks = await ScrapingTask.find({ userId: req.user.id })
      .populate("competitorId", "name domain websiteUrl")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: tasks,
      message: "Scraping tasks retrieved successfully.",
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/tasks - Launch new scraping task with chosen scope
router.post("/", async (req, res, next) => {
  try {
    if (process.env.VERCEL === "1") {
      return res.status(503).json({
        success: false,
        error: {
          code: "PERSISTENT_SERVER_REQUIRED",
          message: "Background scraping tasks require the persistent Node server; serverless execution is not supported.",
        },
      });
    }

    const { competitorId, scope, targetUrl, urlPattern, maxPages } = req.body;

    if (!competitorId) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "competitorId is required." },
      });
    }

    const validScopes = ["entire_website", "specific_page", "single_product", "category", "section"];
    if (!scope || !validScopes.includes(scope)) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: `Scope must be one of: ${validScopes.join(", ")}` },
      });
    }

    if (!targetUrl || typeof targetUrl !== "string") {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "targetUrl is required." },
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
      normalized = normalizeUrl(targetUrl);
    } catch {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid target URL format." },
      });
    }

    if (!isDomainAllowed(normalized, competitor.domain)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "DOMAIN_MISMATCH",
          message: `Target URL domain must match competitor domain (${competitor.domain}).`,
        },
      });
    }
    try {
      await assertSafeUrl(normalized);
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: { code: "UNSAFE_TARGET_URL", message: error.message },
      });
    }

    // Determine effective page limit based on scope
    let effectiveMaxPages = 50;
    if (scope === "single_product" || scope === "specific_page") {
      effectiveMaxPages = 1;
    } else if (maxPages !== undefined && maxPages !== null) {
      const requestedMaxPages = Number(maxPages);
      if (!Number.isInteger(requestedMaxPages) || requestedMaxPages < 1) {
        return res.status(400).json({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "maxPages must be a positive integer." },
        });
      }
      effectiveMaxPages = Math.min(requestedMaxPages, 5000);
    }

    const task = await ScrapingTask.create({
      userId: req.user.id,
      competitorId: competitor._id,
      scope,
      targetUrl: normalized,
      urlPattern: urlPattern ? String(urlPattern).trim() : "",
      maxPages: effectiveMaxPages,
      status: "running",
      startedAt: new Date(),
      heartbeatAt: new Date(),
    });

    if (!launchTaskInBackground(task._id)) {
      await ScrapingTask.updateOne(
        { _id: task._id },
        { $set: { status: "failed", stopReason: "runner_unavailable", errorSummary: "Could not start the background crawler." } },
      );
      return res.status(503).json({
        success: false,
        error: { code: "TASK_RUNNER_UNAVAILABLE", message: "Could not start the background crawler." },
      });
    }

    res.status(202).json({
      success: true,
      data: task,
      message: "Scraping task accepted and running in the background.",
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/tasks/:id - Delete a task
router.delete("/:id", async (req, res, next) => {
  try {
    const task = await ScrapingTask.findOne({ _id: req.params.id, userId: req.user.id });
    if (!task) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Task not found or unauthorized." },
      });
    }
    if (task.status === "running") {
      return res.status(409).json({
        success: false,
        error: { code: "TASK_RUNNING", message: "A running task cannot be deleted." },
      });
    }
    await task.deleteOne();

    res.json({
      success: true,
      message: "Scraping task deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
