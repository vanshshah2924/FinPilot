const mongoose = require("mongoose");

// Savings history. Every change to a goal's saved amount is recorded here.
//   initial    -> amount the goal started with
//   deposit    -> "Add Money" action
//   adjustment -> saved amount edited manually (can be negative)
const goalContributionSchema = new mongoose.Schema(
  {
    goal_id: { type: mongoose.Schema.Types.ObjectId, ref: "Goal", required: true, index: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true },
    type: { type: String, enum: ["initial", "deposit", "adjustment"], default: "deposit" },
    note: { type: String, trim: true, default: "", maxlength: 200 },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model("GoalContribution", goalContributionSchema);