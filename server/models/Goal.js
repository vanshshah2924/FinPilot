const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    target_amount: { type: Number, required: true, min: 1 },
    saved_amount: { type: Number, default: 0, min: 0 },
    target_date: { type: Date, required: true },
    description: { type: String, trim: true, default: "", maxlength: 300 },
    icon: { type: String, default: "savings" },
    color: { type: String, default: "#2563EB" },
    is_completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Goal", goalSchema);