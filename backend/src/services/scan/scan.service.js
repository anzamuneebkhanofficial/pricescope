import mongoose from "mongoose";
import { Product } from "../../models/Product.js";
import { Scan } from "../../models/Scan.js";
import { PriceHistory } from "../../models/PriceHistory.js";
import { safeFetchHtml } from "../scraper/fetcher.js";
import { extractProductData } from "../scraper/extractor.js";

const MAX_PRODUCTS_PER_SCAN = 5; // Starting application limit per PRD section 4.5
const MAX_CONCURRENCY = 2; // Strict concurrency limit of 2 requests
const OVERALL_SCAN_TIMEOUT_MS = 28000; // 28 seconds ceiling for serverless

/**
 * Executes bounded manual scan for a set of product IDs owned by user
 */
export async function executeScan({ userId, productIds }) {
  if (!Array.isArray(productIds) || productIds.length === 0) {
    throw new Error("productIds must be a non-empty array.");
  }

  if (productIds.length > MAX_PRODUCTS_PER_SCAN) {
    throw new Error(`Exceeded maximum limit of ${MAX_PRODUCTS_PER_SCAN} products per scan.`);
  }

  // 1. Fetch only owned products
  const products = await Product.find({
    _id: { $in: productIds },
    userId,
    isActive: true,
  });

  if (products.length === 0) {
    throw new Error("No active owned products found for the requested IDs.");
  }

  // 2. Initialize Scan Record
  const scan = await Scan.create({
    userId,
    status: "running",
    requestedProductIds: products.map((p) => p._id),
    totalCount: products.length,
    successCount: 0,
    failedCount: 0,
    startedAt: new Date(),
    results: [],
  });

  const scanDeadline = Date.now() + OVERALL_SCAN_TIMEOUT_MS;
  const results = [];
  let successCount = 0;
  let failedCount = 0;

  // 3. Worker queue with concurrency = 2
  async function processProduct(product) {
    const startTime = Date.now();
    let resultOutcome = {
      productId: product._id,
      status: "failed",
      extractedPrice: null,
      currency: null,
      availability: null,
      priceChanged: false,
      errorMessage: null,
      durationMs: 0,
    };

    // Check overall scan deadline
    if (Date.now() >= scanDeadline) {
      resultOutcome.errorMessage = "Scan deadline reached before this product could be fetched.";
      failedCount++;
      resultOutcome.durationMs = Date.now() - startTime;
      return resultOutcome;
    }

    try {
      const html = await safeFetchHtml(product.sourceUrl);
      const extracted = extractProductData(html);

      if (!extracted.price) {
        throw new Error("Could not extract a valid price from the product page.");
      }

      const newPriceDecimal = mongoose.Types.Decimal128.fromString(extracted.price);
      const previousPriceStr = product.latestPrice ? product.latestPrice.toString() : null;
      const isPriceDifferent = previousPriceStr !== extracted.price;
      const isAvailabilityDifferent = product.availability !== extracted.availability;

      const meaningChange = !previousPriceStr || isPriceDifferent || isAvailabilityDifferent;

      // Update product's latest values
      product.title = extracted.title || product.title;
      product.latestPrice = newPriceDecimal;
      product.currency = extracted.currency || product.currency;
      product.availability = extracted.availability || product.availability;
      if (extracted.imageUrl) product.imageUrl = extracted.imageUrl;
      product.lastCheckedAt = new Date();
      product.lastScanStatus = "success";
      await product.save();

      // Record price history only if meaningful change occurred
      if (meaningChange) {
        await PriceHistory.create({
          userId,
          productId: product._id,
          scanId: scan._id,
          price: newPriceDecimal,
          currency: product.currency,
          availability: product.availability,
          observedAt: new Date(),
        });
        resultOutcome.priceChanged = true;
      }

      resultOutcome.status = "success";
      resultOutcome.extractedPrice = extracted.price;
      resultOutcome.currency = product.currency;
      resultOutcome.availability = product.availability;
      successCount++;
    } catch (err) {
      resultOutcome.status = "failed";
      resultOutcome.errorMessage = err.message || "Extraction error";
      failedCount++;

      // Never overwrite previously valid latestPrice, just update scan status and time
      product.lastScanStatus = "failed";
      await product.save().catch(() => {});
    }

    resultOutcome.durationMs = Date.now() - startTime;
    return resultOutcome;
  }

  // Pool execution
  const queue = [...products];
  const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, queue.length) }, async () => {
    while (queue.length > 0) {
      const product = queue.shift();
      if (!product) break;
      const res = await processProduct(product);
      results.push(res);
    }
  });

  await Promise.all(workers);

  // 4. Finalize scan status
  let finalStatus = "completed";
  if (successCount === 0 && failedCount > 0) {
    finalStatus = "failed";
  } else if (failedCount > 0) {
    finalStatus = "partial";
  }

  scan.status = finalStatus;
  scan.successCount = successCount;
  scan.failedCount = failedCount;
  scan.results = results;
  scan.finishedAt = new Date();
  if (failedCount > 0) {
    const sampleErrors = results
      .filter((r) => r.errorMessage)
      .map((r) => r.errorMessage)
      .slice(0, 3)
      .join("; ");
    scan.errorSummary = sampleErrors;
  }
  await scan.save();

  return scan;
}
