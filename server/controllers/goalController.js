const mongoose = require("mongoose");
const Goal = require("../models/Goal");
const GoalContribution = require("../models/GoalContribution");
const { notifyGoalProgress } = require("../services/notificationService");

/* ---------- helpers ---------- */

// ⚠ Adjust if your auth middleware attaches the user differently
const getUserId = (req) =>
  req.user?._id ||
  req.user?.id ||
  req.user?.userId ||
  req.userId;

const ICONS = ["home", "car", "laptop", "travel", "education", "wedding", "electronics", "savings", "other"];
const HEX = /^#[0-9a-f]{6}$/i;
const STATUSES = ["on_track", "needs_attention", "overdue", "completed"];

const DAY_MS = 86400000;
const MONTH_DAYS = 30;

// A saving pace only counts toward the status when there is enough history.
// To let a single deposit count, set MIN_DEPOSITS = 1 and MIN_DAYS = 0.
const MIN_DEPOSITS = 2;
const MIN_DAYS = 14;

const dateStr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || "").slice(0, 10));
const toDate = (v) => new Date(`${dateStr(v)}T00:00:00.000Z`);
const todayStr = () => new Date().toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS);
const monthKey = (d) => d.getUTCFullYear() * 12 + d.getUTCMonth();

// Deposit totals per goal ("Add Money" only; starting amounts and adjustments are not a saving pace)
async function depositStats(goalIds) {
  if (!goalIds.length) return new Map();
  const rows = await GoalContribution.aggregate([
    { $match: { goal_id: { $in: goalIds }, type: "deposit" } },
    { $group: { _id: "$goal_id", total: { $sum: "$amount" }, count: { $sum: 1 }, first: { $min: "$date" } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

// Projects a completion date from the deposit history
function projection(remaining, dep) {
  const none = { avgMonthly: 0, estimatedDate: null, estimatedMonths: null, reliable: false };
  if (!dep || dep.total <= 0) return none;

  const now = new Date();
  const daysSinceFirst = Math.max((now - dep.first) / DAY_MS, 0);
  const span = Math.max(daysSinceFirst, MONTH_DAYS);
  const avgMonthly = dep.total / (span / MONTH_DAYS);
  const reliable = dep.count >= MIN_DEPOSITS && daysSinceFirst >= MIN_DAYS;

  let estimatedDate = null;
  let estimatedMonths = null;
  if (remaining > 0 && avgMonthly > 0) {
    const monthsNeeded = remaining / avgMonthly;
    estimatedMonths = Math.ceil(monthsNeeded);
    estimatedDate = new Date(now.getTime() + Math.ceil(monthsNeeded * MONTH_DAYS) * DAY_MS)
      .toISOString()
      .slice(0, 10);
  }
  return { avgMonthly: Math.round(avgMonthly), estimatedDate, estimatedMonths, reliable };
}

// Status priority:
//   1. completed        saved >= target
//   2. overdue          target date passed
//   3. needs_attention  reliable pace projects completion AFTER the target date
//   4. on_track         otherwise
// Without a reliable pace, falls back to comparing progress with elapsed time.
function enrich(goal, dep) {
  const o = goal.toObject ? goal.toObject() : goal;
  const target = o.target_amount;
  const saved = o.saved_amount;
  const raw = target > 0 ? (saved / target) * 100 : 0;
  const remaining = Math.max(target - saved, 0);

  const today = todayStr();
  const targetDay = dateStr(o.target_date);
  const daysRemaining = dayDiff(targetDay, today);
  const proj = projection(remaining, dep);

  let status;
  let reason;
  if (saved >= target) {
    status = "completed";
    reason = "goal_reached";
  } else if (daysRemaining < 0) {
    status = "overdue";
    reason = "deadline_passed";
  } else if (proj.reliable && proj.estimatedDate) {
    // finishing exactly on the target date is not late
    const late = proj.estimatedDate > targetDay;
    status = late ? "needs_attention" : "on_track";
    reason = late ? "pace_after_deadline" : "pace_within_deadline";
  } else {
    const created = dateStr(o.createdAt || new Date());
    const total = dayDiff(targetDay, created);
    const elapsed = dayDiff(today, created);
    const expected = total > 0 ? Math.min(Math.max((elapsed / total) * 100, 0), 100) : 100;
    // 10 point tolerance before a goal is flagged
    const behind = raw + 10 < expected;
    status = behind ? "needs_attention" : "on_track";
    reason = behind ? "behind_schedule" : "on_schedule";
  }

  return {
    ...o,
    remaining,
    // never above 100, and never shows 100 until the goal is actually complete
    progress: saved >= target ? 100 : Math.min(Math.round(raw), 99),
    status,
    status_reason: reason,
    days_remaining: daysRemaining,
    avg_monthly: proj.avgMonthly,
    estimated_completion_date: saved >= target ? null : proj.estimatedDate,
    estimated_months: saved >= target ? null : proj.estimatedMonths,
    estimate_reliable: proj.reliable,
  };
}

// enrich() for a single goal (loads its deposit stats first)
async function enrichOne(goal) {
  const stats = await depositStats([goal._id]);
  return enrich(goal, stats.get(String(goal._id)));
}

function buildData(body) {
  const name = String(body.name ?? "").trim();
  if (!name) return { error: "Goal name is required." };
  if (name.length > 80) return { error: "Goal name must be 80 characters or fewer." };

  const target = Number(body.target_amount);
  if (!Number.isFinite(target) || target <= 0) return { error: "Target amount must be greater than 0." };

  const saved = body.saved_amount === undefined || body.saved_amount === "" ? 0 : Number(body.saved_amount);
  if (!Number.isFinite(saved) || saved < 0) return { error: "Saved amount can't be negative." };

  const dstr = dateStr(body.target_date);
  const date = toDate(dstr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dstr) || isNaN(date)) return { error: "Choose a valid target date." };

  const description = String(body.description ?? "").trim();
  if (description.length > 300) return { error: "Description must be 300 characters or fewer." };

  const icon = body.icon || "savings";
  if (!ICONS.includes(icon)) return { error: "Invalid goal icon." };

  const color = body.color || "#2563EB";
  if (!HEX.test(color)) return { error: "Invalid goal color." };

  return {
    data: {
      name,
      target_amount: target,
      saved_amount: saved,
      target_date: date,
      description,
      icon,
      color,
      is_completed: saved >= target,
    },
  };
}

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

/* ---------- handlers ---------- */

// GET /api/goals?status=all|active|on_track|needs_attention|overdue|completed
exports.getGoals = async (req, res) => {
  try {
    const goals = await Goal.find({ user_id: getUserId(req) }).sort({ createdAt: -1 });
    const stats = await depositStats(goals.map((g) => g._id));
    let data = goals.map((g) => enrich(g, stats.get(String(g._id))));

    const { status } = req.query;
    if (status === "active") data = data.filter((g) => g.status !== "completed");
    else if (STATUSES.includes(status)) data = data.filter((g) => g.status === status);

    res.json({ success: true, data });
  } catch (err) {
    console.error("getGoals:", err);
    res.status(500).json({ success: false, message: "Failed to load goals." });
  }
};

// GET /api/goals/:id  (goal + savings history + insights)
exports.getGoal = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid goal id." });

    const goal = await Goal.findOne({ _id: req.params.id, user_id: userId });
    if (!goal) return res.status(404).json({ success: false, message: "Goal not found." });

    const contributions = await GoalContribution.find({ goal_id: goal._id }).sort({ date: -1, createdAt: -1 });
    const data = await enrichOne(goal);

    const deposits = contributions.filter((c) => c.type === "deposit");
    const now = new Date();
    const thisMonth = deposits
      .filter((c) => monthKey(c.date) === monthKey(now))
      .reduce((s, c) => s + c.amount, 0);
    const totalDeposits = deposits.reduce((s, c) => s + c.amount, 0);

    res.json({
      success: true,
      data: {
        ...data,
        contributions,
        stats: {
          thisMonth,
          avgMonthly: data.avg_monthly,
          estimatedMonths: data.estimated_months,
          totalDeposits,
        },
      },
    });
  } catch (err) {
    console.error("getGoal:", err);
    res.status(500).json({ success: false, message: "Failed to load goal." });
  }
};

// POST /api/goals
exports.createGoal = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { error, data } = buildData(req.body);
    if (error) return res.status(400).json({ success: false, message: error });

    if (dateStr(data.target_date) < todayStr()) {
      return res.status(400).json({ success: false, message: "Target date can't be in the past." });
    }

    const goal = await Goal.create({ ...data, user_id: userId });

    if (data.saved_amount > 0) {
      await GoalContribution.create({
        goal_id: goal._id,
        user_id: userId,
        amount: data.saved_amount,
        type: "initial",
        note: "Starting amount",
      });
    }

    res.status(201).json({ success: true, data: await enrichOne(goal) });
  } catch (err) {
    console.error("createGoal:", err);
    res.status(500).json({ success: false, message: "Failed to create goal." });
  }
};

// PUT /api/goals/:id
exports.updateGoal = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid goal id." });

    const existing = await Goal.findOne({ _id: req.params.id, user_id: userId });
    if (!existing) return res.status(404).json({ success: false, message: "Goal not found." });

    const { error, data } = buildData({ ...existing.toObject(), ...req.body });
    if (error) return res.status(400).json({ success: false, message: error });

    const diff = data.saved_amount - existing.saved_amount;

    Object.assign(existing, data);
    await existing.save();

    // Keep the savings history in sync when the saved amount is edited by hand
    if (diff !== 0) {
      await GoalContribution.create({
        goal_id: existing._id,
        user_id: userId,
        amount: diff,
        type: "adjustment",
        note: "Saved amount edited",
      });
    }

    res.json({ success: true, data: await enrichOne(existing) });
  } catch (err) {
    console.error("updateGoal:", err);
    res.status(500).json({ success: false, message: "Failed to update goal." });
  }
};

// DELETE /api/goals/:id
exports.deleteGoal = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid goal id." });

    const deleted = await Goal.findOneAndDelete({ _id: req.params.id, user_id: getUserId(req) });
    if (!deleted) return res.status(404).json({ success: false, message: "Goal not found." });

    await GoalContribution.deleteMany({ goal_id: deleted._id });
    res.json({ success: true, message: "Goal deleted." });
  } catch (err) {
    console.error("deleteGoal:", err);
    res.status(500).json({ success: false, message: "Failed to delete goal." });
  }
};

// POST /api/goals/:id/contribute   { amount, note? }
exports.contributeToGoal = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!validId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid goal id." });

    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: "Amount must be greater than 0." });
    }
    const note = String(req.body.note ?? "").trim();
    if (note.length > 200) return res.status(400).json({ success: false, message: "Note must be 200 characters or fewer." });

    const goal = await Goal.findOneAndUpdate(
      { _id: req.params.id, user_id: userId },
      { $inc: { saved_amount: amount } },
      { new: true }
    );
    if (!goal) return res.status(404).json({ success: false, message: "Goal not found." });

    const completed = goal.saved_amount >= goal.target_amount;
    if (goal.is_completed !== completed) {
      goal.is_completed = completed;
      await goal.save();
    }

    const contribution = await GoalContribution.create({
      goal_id: goal._id,
      user_id: userId,
      amount,
      type: "deposit",
      note,
    });

    // Never fails the request: it logs its own errors
    await notifyGoalProgress(userId, goal, amount, contribution._id);

    res.status(201).json({ success: true, data: await enrichOne(goal) });
  } catch (err) {
    console.error("contributeToGoal:", err);
    res.status(500).json({ success: false, message: "Failed to add money to goal." });
  }
};