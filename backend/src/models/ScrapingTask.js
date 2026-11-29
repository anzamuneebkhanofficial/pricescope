import mongoose from "mongoose";

const ScrapingTaskSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    competitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competitor",
      required: true,
      index: true,
    },
    scope: {
      type: String,
      enum: ["entire_website", "specific_page", "single_product", "category", "section"],
      required: true,
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    urlPattern: {
      type: String,
      default: "",
      trim: true,
    },
    maxPages: {
      type: Number,
      default: 50,
      min: 1,
      max: 5000,
    },
    status: {
      type: String,
      enum: ["pending", "running", "completed", "partial", "failed", "interrupted"],
      default: "pending",
      index: true,
    },
    pagesCrawled: {
      type: Number,
      default: 0,
    },
    pagesFailed: {
      type: Number,
      default: 0,
    },
    pagesSkipped: {
      type: Number,
      default: 0,
    },
    urlsFound: {
      type: Number,
      default: 0,
    },
    urlsFetched: {
      type: Number,
      default: 0,
    },
    failedUrls: {
      type: [{ url: String, reason: String, _id: false }],
      default: [],
    },
    skippedUrls: {
      type: [{ url: String, reason: String, _id: false }],
      default: [],
    },
    stopReason: {
      type: String,
      default: null,
    },
    productsDiscovered: {
      type: Number,
      default: 0,
    },
    newProductsCount: {
      type: Number,
      default: 0,
    },
    existingProductsCount: {
      type: Number,
      default: 0,
    },
    duplicatesSkipped: {
      type: Number,
      default: 0,
    },
    failedExtractions: {
      type: Number,
      default: 0,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    heartbeatAt: {
      type: Date,
      default: null,
      index: true,
    },
    errorSummary: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ScrapingTaskSchema.index({ userId: 1, createdAt: -1 });
ScrapingTaskSchema.index({ userId: 1, status: 1 });

export const ScrapingTask =
  mongoose.models.ScrapingTask || mongoose.model("ScrapingTask", ScrapingTaskSchema);
