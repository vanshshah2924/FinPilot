const mongoose = require("mongoose");

/**
 * One uploaded CSV = one ImportBatch.
 *  - status "preview":   file parsed, nothing saved to transactions yet
 *  - status "importing": confirm clicked, rows are being saved (blocks double-clicks)
 *  - status "completed" | "partial" | "failed": finished, counts are final
 *
 * While in preview the parsed cells are kept (rawRows) so the SERVER can
 * re-validate at confirm time. The browser never sends amounts or user ids.
 * Preview batches delete themselves after 1 hour (TTL on expiresAt); finished
 * batches drop the file contents and keep only counts + a short error list.
 */
const importBatchSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    filename: { type: String, default: "upload.csv", maxlength: 160 },
    size: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["preview", "importing", "completed", "partial", "failed"],
      default: "preview",
      index: true,
    },

    headers: { type: [String], default: [] },
    rawRows: { type: [[String]], default: [] },
    rowCount: { type: Number, default: 0 },
    mapping: { type: mongoose.Schema.Types.Mixed, default: {} },
    options: { type: mongoose.Schema.Types.Mixed, default: {} },

    counts: {
      total: { type: Number, default: 0 },
      imported: { type: Number, default: 0 },
      skippedByUser: { type: Number, default: 0 },
      duplicates: { type: Number, default: 0 },
      invalid: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    errorSummary: { type: [{ row: Number, message: String, _id: false }], default: [] },

    finishedAt: { type: Date, default: null },
    // Only set while status === "preview". TTL index removes abandoned previews.
    expiresAt: { type: Date, default: undefined },
  },
  { timestamps: true }
);

importBatchSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
importBatchSchema.index({ user_id: 1, createdAt: -1 });

module.exports = mongoose.models.ImportBatch || mongoose.model("ImportBatch", importBatchSchema);
