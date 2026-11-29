import mongoose from "mongoose";

const ProductSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    sku: {
      type: String,
      default: "",
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
    },
    ourPrice: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    currency: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
    },
    // Optional Competitor link for Price Comparison
    competitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competitor",
      default: null,
      index: true,
    },
    competitorProductUrl: {
      type: String,
      default: "",
      trim: true,
    },
    matchedCompetitorPrice: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    priceDifference: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    lastComparedAt: {
      type: Date,
      default: null,
    },
    // Scan service fields
    sourceUrl: {
      type: String,
      default: "",
      trim: true,
    },
    normalizedUrl: {
      type: String,
      default: "",
      trim: true,
    },
    latestPrice: {
      type: mongoose.Schema.Types.Decimal128,
      default: null,
    },
    availability: {
      type: String,
      default: "Unknown",
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    imageUrl: {
      type: String,
      default: null,
      trim: true,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastScanStatus: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        if (ret.ourPrice) ret.ourPrice = ret.ourPrice.toString();
        if (ret.matchedCompetitorPrice)
          ret.matchedCompetitorPrice = ret.matchedCompetitorPrice.toString();
        if (ret.priceDifference) ret.priceDifference = ret.priceDifference.toString();
        if (ret.latestPrice) ret.latestPrice = ret.latestPrice.toString();
        return ret;
      },
    },
  }
);

ProductSchema.index({ userId: 1, createdAt: -1 });
ProductSchema.index({ userId: 1, isActive: 1 });
ProductSchema.index({ competitorId: 1, normalizedUrl: 1 });

export const Product = mongoose.models.Product || mongoose.model("Product", ProductSchema);
