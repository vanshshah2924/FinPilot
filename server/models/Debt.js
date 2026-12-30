const mongoose = require("mongoose");

const debtSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: ["borrowed", "lent"], required: true },
    counterparty_name: { type: String, required: true, trim: true, maxlength: 100 },
    principal_amount: { type: Number, required: true, min: [0.01, "Principal must be positive"] },
    interest_rate: { type: Number, default: 0, min: 0, max: 100 }, // annual %
    interest_type: { type: String, enum: ["none", "simple", "compound"], default: "none" },
    start_date: { type: Date, required: true },
    due_date: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    status: { type: String, enum: ["active", "settled", "cancelled"], default: "active" },
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: "Account", default: null },
  },
  { timestamps: true }
);


debtSchema.pre("validate", async function () {
  if (
    this.due_date &&
    this.start_date &&
    this.due_date < this.start_date
  ) {
    throw new Error("Due date cannot be before start date");
  }
});


debtSchema.index({ user_id: 1, status: 1, due_date: 1 });

module.exports = mongoose.model("Debt", debtSchema);