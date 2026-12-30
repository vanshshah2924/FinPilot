const mongoose = require("mongoose");

const debtRepaymentSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    debt_id: { type: mongoose.Schema.Types.ObjectId, ref: "Debt", required: true, index: true },
    amount: { type: Number, required: true, min: [0.01, "Amount must be positive"] },
    payment_date: { type: Date, required: true },
    principal_component: { type: Number, required: true, min: 0 },
    interest_component: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
    transaction_id: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("DebtRepayment", debtRepaymentSchema);