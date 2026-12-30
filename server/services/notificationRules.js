// Decides WHEN an alert is due. It only builds candidate notifications from real
// Budget / Goal / Transaction data; notificationService.js saves them (once per event).
const mongoose = require("mongoose");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const Transaction = require("../models/Transaction");

const DAY_MS = 86400000;

const money = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const dateStr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || "").slice(0, 10));
const todayStr = () => new Date().toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS);
const fmtDay = (s) =>
  new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
  });

// Budget alerts: each active budget whose period includes today.
//   spent >= budget            -> "over"    (danger)
//   spent >= alert_percentage  -> "warning" (once per budget)
async function evaluateBudgets(userId) {
  const now = new Date();
  const uid = new mongoose.Types.ObjectId(String(userId));

  const budgets = await Budget.find({
    user_id: userId,
    is_active: true,
    start_date: { $lte: now },
    end_date: { $gte: now },
  }).populate("category_id", "name");

  const results = await Promise.all(
    budgets.map(async (b) => {
      const catId = b.category_id?._id;
      if (!catId || !(b.amount > 0)) return null;

      const [row] = await Transaction.aggregate([
        {
          $match: {
            user_id: uid,
            category_id: catId,
            type: "expense",
            transaction_date: { $gte: b.start_date, $lte: b.end_date },
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]);

      const spent = row?.total || 0;
      const pct = (spent / b.amount) * 100;
      const name = b.category_id.name || "Budget";

      if (spent >= b.amount) {
        const over = spent - b.amount;
        return {
          type: "budget",
          level: "danger",
          title: "Budget exceeded",
          message:
            over > 0
              ? `You've spent ${money(spent)} of your ${money(b.amount)} ${name} budget, ${money(over)} over.`
              : `You've used all of your ${money(b.amount)} ${name} budget.`,
          target_url: "/budgets",
          source_id: b._id,
          dedupe_key: `budget:${b._id}:over`,
        };
      }
      if (pct >= b.alert_percentage) {
        return {
          type: "budget",
          level: "warning",
          title: "Budget alert",
          message: `You've used ${Math.round(pct)}% of your ${money(b.amount)} ${name} budget. ${money(b.amount - spent)} remaining.`,
          target_url: "/budgets",
          source_id: b._id,
          dedupe_key: `budget:${b._id}:warning`,
        };
      }
      return null;
    })
  );

  return results.filter(Boolean);
}

// Goal reminders for incomplete goals:
//   target date within `days` (including today) -> deadline reminder
//   target date already passed                  -> overdue
// The target date is part of the key, so changing the date re-arms the reminder.
async function evaluateGoals(userId, days = 7) {
  const goals = await Goal.find({ user_id: userId, is_completed: false });
  const today = todayStr();
  const out = [];

  for (const g of goals) {
    if (g.saved_amount >= g.target_amount) continue;
    const targetDay = dateStr(g.target_date);
    const left = dayDiff(targetDay, today);
    const remaining = Math.max(g.target_amount - g.saved_amount, 0);

    if (left < 0) {
      out.push({
        type: "goal",
        level: "danger",
        title: "Goal overdue",
        message: `"${g.name}" passed its target date (${fmtDay(targetDay)}). ${money(remaining)} still to save.`,
        target_url: "/goals",
        source_id: g._id,
        dedupe_key: `goal:${g._id}:overdue:${targetDay}`,
      });
    } else if (left <= days) {
      const when = left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`;
      out.push({
        type: "goal",
        level: "warning",
        title: "Goal deadline approaching",
        message: `"${g.name}" is due ${when} (${fmtDay(targetDay)}). ${money(remaining)} still to save.`,
        target_url: "/goals",
        source_id: g._id,
        dedupe_key: `goal:${g._id}:due:${targetDay}`,
      });
    }
  }
  return out;
}

module.exports = { evaluateBudgets, evaluateGoals, money };