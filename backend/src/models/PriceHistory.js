import mongoose from "mongoose";

const PriceHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      index: true,
      default: null,
    },
    scrapedItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScrapedItem",
      index: true,
      default: null,
    },
    competitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competitor",
      index: true,
      default: null,
    },
    scanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scan",
      default: null,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScrapingTask",
      index: true,
      default: null,
    },
    price: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    availability: {
      type: String,
      enum: ["InStock", "OutOfStock", "PreOrder", "Unknown"],
      default: "Unknown",
    },
    observedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        if (ret.price !== undefined && ret.price !== null) {
          ret.price = ret.price.toString();
        }
        return ret;
      },
    },
  }
);

PriceHistorySchema.index({ userId: 1, productId: 1, observedAt: -1 });
PriceHistorySchema.index({ productId: 1, observedAt: -1 });

export const PriceHistory = mongoose.models.PriceHistory || mongoose.model("PriceHistory", PriceHistorySchema);
