import mongoose from "mongoose";

const ScanResultItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    status: {
      type: String,
      enum: ["success", "failed"],
      required: true,
    },
    extractedPrice: {
      type: String,
      default: null,
    },
    currency: {
      type: String,
      default: null,
    },
    availability: {
      type: String,
      default: null,
    },
    priceChanged: {
      type: Boolean,
      default: false,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const ScanSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["running", "completed", "partial", "failed"],
      default: "running",
      index: true,
    },
    requestedProductIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
      },
    ],
    totalCount: {
      type: Number,
      default: 0,
    },
    successCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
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
    results: [ScanResultItemSchema],
    errorSummary: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ScanSchema.index({ userId: 1, createdAt: -1 });

export const Scan = mongoose.models.Scan || mongoose.model("Scan", ScanSchema);
