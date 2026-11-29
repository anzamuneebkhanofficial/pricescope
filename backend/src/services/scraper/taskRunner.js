import mongoose from "mongoose";
import { Competitor } from "../../models/Competitor.js";
import { PriceHistory } from "../../models/PriceHistory.js";
import { ScrapedItem } from "../../models/ScrapedItem.js";
import { ScrapingTask } from "../../models/ScrapingTask.js";
import { logger } from "../../utils/logger.js";
import { executeCrawleeCrawl } from "./crawleeAdapter.js";

const activeRuns = new Map();
const allowedAvailability = new Set(["InStock", "OutOfStock", "PreOrder", "Unknown"]);

function normalizedAvailability(value) {
  return allowedAvailability.has(value) ? value : "Unknown";
}

async function saveDiscoveredItem({ item, task, competitor }) {
  const identity = {
    competitorId: competitor._id,
    normalizedUrl: item.normalizedUrl,
  };
  const existing = await ScrapedItem.findOne(identity)
    .select("_id taskId price availability currency")
    .lean();
  const now = new Date();
  const fields = {
    taskId: task._id,
    title: item.title,
    entityType: item.entityType || "general",
    sourceUrl: item.sourceUrl,
    category: item.category || "General",
    scrapedAt: now,
  };

  const nextAvailability = item.availability && item.availability !== "Unknown"
    ? item.availability
    : existing?.availability || "Unknown";
  fields.availability = nextAvailability;
  if (item.summary) fields.summary = item.summary;
  if (item.imageUrl) fields.imageUrl = item.imageUrl;
  if (item.attributes && Object.keys(item.attributes).length > 0) fields.attributes = item.attributes;
  if (item.rawStructuredData) fields.rawStructuredData = item.rawStructuredData;
  if (item.price !== null && item.price !== undefined) {
    fields.price = mongoose.Types.Decimal128.fromString(item.price);
    fields.currency = item.currency || "USD";
  }

  let writeResult;
  try {
    writeResult = await ScrapedItem.updateOne(
      identity,
      {
        $set: fields,
        $setOnInsert: { userId: task.userId },
      },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    writeResult = await ScrapedItem.updateOne(identity, { $set: fields });
    if (writeResult.matchedCount !== 1) throw error;
  }

  const inserted = writeResult.upsertedCount === 1;
  const itemId = writeResult.upsertedId || existing?._id || (await ScrapedItem.findOne(identity).select("_id").lean())?._id;
  if (!itemId) throw new Error(`Could not resolve saved item identity for ${item.normalizedUrl}`);

  const previousPrice = existing?.price?.toString() ?? null;
  const nextPrice = item.price == null ? null : String(item.price);
  const priceChanged = nextPrice !== null && previousPrice !== nextPrice;
  const availabilityChanged = existing && existing.availability !== nextAvailability;

  const taskCounters = inserted
    ? { newProductsCount: 1 }
    : existing?.taskId?.toString() === task._id.toString()
      ? {}
      : { existingProductsCount: 1, duplicatesSkipped: 1 };
  await ScrapingTask.updateOne(
    { _id: task._id, status: "running" },
    {
      ...(Object.keys(taskCounters).length > 0 ? { $inc: taskCounters } : {}),
      $set: { heartbeatAt: now },
    },
  );

  if (nextPrice !== null && (inserted || priceChanged || availabilityChanged)) {
    await PriceHistory.create({
      userId: task.userId,
      scrapedItemId: itemId,
      competitorId: competitor._id,
      taskId: task._id,
      price: mongoose.Types.Decimal128.fromString(nextPrice),
      currency: item.currency || existing?.currency || "USD",
      availability: normalizedAvailability(item.availability),
      observedAt: now,
    });
  }
}

function summarizeFailures(failedUrls) {
  if (!failedUrls.length) return null;
  const firstFailures = failedUrls.slice(0, 5).map(({ url, reason }) => `${url}: ${reason}`);
  const remainingCount = failedUrls.length - firstFailures.length;
  return `${failedUrls.length} URL(s) failed or were skipped. ${firstFailures.join(" | ")}${remainingCount > 0 ? ` | and ${remainingCount} more` : ""}`;
}

async function runTask(taskId) {
  let task;

  try {
    task = await ScrapingTask.findById(taskId);
    if (!task || task.status !== "running") return;

    const competitor = await Competitor.findOne({
      _id: task.competitorId,
      userId: task.userId,
    });
    if (!competitor) throw new Error("Competitor not found for this scraping task.");

    await ScrapingTask.updateOne(
      { _id: task._id, status: "running" },
      { $set: { heartbeatAt: new Date() } },
    );

    const result = await executeCrawleeCrawl({
      runId: task._id.toString(),
      scope: task.scope,
      targetUrl: task.targetUrl,
      allowedDomain: competitor.domain,
      urlPattern: task.urlPattern,
      maxPages: task.maxPages,
      customCookies: competitor.customCookies || "",
      customHeaders: competitor.customHeaders || {},
      onItemDiscovered: (item) => saveDiscoveredItem({ item, task, competitor }),
      onPageCrawled: async () => {
        await ScrapingTask.updateOne(
          { _id: task._id, status: "running" },
          { $inc: { pagesCrawled: 1 }, $set: { heartbeatAt: new Date() } },
        );
      },
    });

    const hasFailures = result.pagesFailed > 0 || result.failedUrls.length > 0;
    const status = result.pagesCrawled === 0
      ? "failed"
      : hasFailures || result.items.length === 0
        ? "partial"
        : "completed";
    const errorSummary = summarizeFailures(result.failedUrls)
      || (result.items.length === 0
        ? "Pages were fetched, but no valid products or structured entities were extracted."
        : null);

    await ScrapingTask.updateOne(
      { _id: task._id, status: "running" },
      {
        $set: {
          status,
          pagesCrawled: result.pagesCrawled,
          pagesFailed: result.pagesFailed,
          productsDiscovered: result.items.length,
          failedUrls: result.failedUrls,
          skippedUrls: result.skippedUrls,
          urlsFound: result.urlsFound,
          urlsFetched: result.urlsFetched,
          pagesSkipped: result.pagesSkipped,
          failedExtractions: result.itemsRejected,
          stopReason: result.stopReason,
          errorSummary,
          finishedAt: new Date(),
          heartbeatAt: new Date(),
        },
      },
    );

    logger.info(
      {
        taskId: task._id,
        status,
        pagesCrawled: result.pagesCrawled,
        pagesFailed: result.pagesFailed,
        urlsFound: result.urlsFound,
        urlsFetched: result.urlsFetched,
        pagesSkipped: result.pagesSkipped,
        itemsSaved: result.items.length,
        stopReason: result.stopReason,
      },
      "Background scrape task finished",
    );
  } catch (error) {
    const failedUrls = Array.isArray(error.failedUrls)
      ? error.failedUrls
      : error.skippedUrls
        ? []
        : task
          ? [{ url: task.targetUrl, reason: error.message || "Crawling error" }]
          : [];
    await ScrapingTask.updateOne(
      { _id: task?._id || taskId, status: "running" },
      {
        $set: {
          status: "failed",
          errorSummary: error.message || "Crawling error",
          failedUrls,
          skippedUrls: error.skippedUrls || [],
          pagesFailed: task ? 1 : 0,
          urlsFound: task ? 1 : 0,
          stopReason: "fatal_error",
          finishedAt: new Date(),
          heartbeatAt: new Date(),
        },
      },
    );
    logger.error({ taskId: task?._id || taskId, error: error.message }, "Background scrape task failed");
  }
}

export function launchTaskInBackground(taskId) {
  const key = taskId.toString();
  if (activeRuns.has(key)) return false;

  const run = new Promise((resolve) => {
    setImmediate(async () => {
      try {
        await runTask(taskId);
      } catch (error) {
        logger.error({ taskId: key, error: error.message }, "Background task runner could not start");
      } finally {
        activeRuns.delete(key);
        resolve();
      }
    });
  });
  activeRuns.set(key, run);
  return true;
}

export async function recoverInterruptedTasks() {
  const now = new Date();
  const result = await ScrapingTask.updateMany(
    { status: "running" },
    {
      $set: {
        status: "interrupted",
        stopReason: "server_restart",
        errorSummary: "The in-process crawl was interrupted when the server restarted.",
        finishedAt: now,
        heartbeatAt: now,
      },
    },
  );
  if (result.modifiedCount > 0) {
    logger.warn({ count: result.modifiedCount }, "Marked unfinished crawl tasks as interrupted after startup");
  }
}

export async function markStaleTasksInterrupted(userId) {
  const staleBefore = new Date(Date.now() - 60 * 60 * 1000);
  const interruptedAt = new Date();
  const result = await ScrapingTask.updateMany(
    {
      status: "running",
      ...(userId ? { userId } : {}),
      $or: [
        { heartbeatAt: { $lt: staleBefore } },
        { heartbeatAt: null, updatedAt: { $lt: staleBefore } },
      ],
    },
    {
      $set: {
        status: "interrupted",
        stopReason: "stale_heartbeat",
        errorSummary: "Task was interrupted after 60 minutes without a heartbeat.",
        finishedAt: interruptedAt,
        heartbeatAt: interruptedAt,
      },
    },
  );
  return result.modifiedCount;
}

export async function waitForTaskRuns() {
  await Promise.all(activeRuns.values());
}
