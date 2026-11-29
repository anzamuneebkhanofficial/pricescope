import mongoose from "mongoose";

const ScrapedItemSchema = new mongoose.Schema(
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
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScrapingTask",
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    entityType: {
      type: String,
      default: "general",
      trim: true,
    },
    summary: {
      type: String,
      default: null,
      trim: true,
    },
    price: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    originalPrice: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    currency: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
    },
    availability: {
      type: String,
      default: "Unknown",
    },
    imageUrl: {
      type: String,
      default: null,
      trim: true,
    },
    sourceUrl: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedUrl: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    attributes: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    rawStructuredData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    scrapedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        if (ret.price) ret.price = ret.price.toString();
        if (ret.originalPrice) ret.originalPrice = ret.originalPrice.toString();
        return ret;
      },
    },
  }
);

// Prevent duplicates per competitor by normalized URL
ScrapedItemSchema.index({ competitorId: 1, normalizedUrl: 1 }, { unique: true });
ScrapedItemSchema.index({ userId: 1, scrapedAt: -1 });

export const ScrapedItem =
  mongoose.models.ScrapedItem || mongoose.model("ScrapedItem", ScrapedItemSchema);
