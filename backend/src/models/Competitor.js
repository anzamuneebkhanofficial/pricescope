import mongoose from "mongoose";

const CompetitorSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    websiteUrl: {
      type: String,
      required: true,
      trim: true,
    },
    domain: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    customCookies: {
      type: String,
      default: "",
      trim: true,
    },
    customHeaders: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

CompetitorSchema.index({ userId: 1, createdAt: -1 });

export const Competitor = mongoose.models.Competitor || mongoose.model("Competitor", CompetitorSchema);
