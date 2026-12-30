const mongoose = require("mongoose");
const Debt = require("../models/Debt");
const DebtRepayment = require("../models/DebtRepayment");
const { round, computeStats, allocateRepayment } = require("../services/debtService");


const uid = (req) => {
  const userId = req.user?.userId || req.user?._id || req.user?.id;

  if (!userId) {
    throw new Error("Authenticated user ID is missing from req.user");
  }

  return userId;
};

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const EPS = 0.005;

// Only whitelisted fields are accepted; user_id always comes from the JWT.
const pick = (b) => {
  const o = {};
  ["title", "type", "counterparty_name", "principal_amount", "interest_rate", "interest_type", "start_date", "due_date", "notes", "account_id"].forEach((k) => {
    if (b[k] !== undefined) o[k] = b[k] === "" ? null : b[k];
  });
  return o;
};

async function getOwned(req, res) {
  if (!validId(req.params.id)) { res.status(400).json({ message: "Invalid debt id" }); return null; }
  const debt = await Debt.findOne({ _id: req.params.id, user_id: uid(req) });
  if (!debt) { res.status(404).json({ message: "Debt not found" }); return null; }
  return debt;
}

const withStats = (debt, reps) => ({ ...debt.toObject(), stats: computeStats(debt, reps) });
const fail = (res, e) => res.status(e.name === "ValidationError" ? 400 : 500).json({ message: e.message });

exports.createDebt = async (req, res) => {
  try {
    const data = pick(req.body);
    if (data.interest_type === "none") data.interest_rate = 0;
    const debt = await Debt.create({ ...data, user_id: uid(req) });
    res.status(201).json(withStats(debt, []));
  } catch (e) { fail(res, e); }
};

exports.getDebts = async (req, res) => {
  try {
    const { type, status, search, sort = "createdAt_desc" } = req.query;
    const q = { user_id: uid(req) };
    if (type === "borrowed" || type === "lent") q.type = type;
    const debts = await Debt.find(q);
    const reps = await DebtRepayment.find({ user_id: uid(req) });
    let list = debts.map((d) => withStats(d, reps.filter((r) => String(r.debt_id) === String(d._id))));

    if (status) list = list.filter((d) => (status === "overdue" || status === "due_soon" ? d.stats.displayStatus === status : d.status === status));
    if (search) {
      const s = search.toLowerCase();
      list = list.filter((d) => d.title.toLowerCase().includes(s) || d.counterparty_name.toLowerCase().includes(s));
    }
    const sorters = {
      amount_desc: (a, b) => b.stats.totalOutstanding - a.stats.totalOutstanding,
      amount_asc: (a, b) => a.stats.totalOutstanding - b.stats.totalOutstanding,
      due_asc: (a, b) => (a.due_date ? new Date(a.due_date) : Infinity) - (b.due_date ? new Date(b.due_date) : Infinity),
      createdAt_desc: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    };
    list.sort(sorters[sort] || sorters.createdAt_desc);
    res.json(list);
  } catch (e) { fail(res, e); }
};

exports.getSummary = async (req, res) => {
  try {
    const debts = await Debt.find({ user_id: uid(req), status: { $ne: "cancelled" } });
    const reps = await DebtRepayment.find({ user_id: uid(req) });
    const s = { totalBorrowed: 0, borrowedOutstanding: 0, totalLent: 0, lentOutstanding: 0, repaidByYou: 0, collected: 0, dueSoon: 0, overdue: 0, settled: 0 };
    for (const d of debts) {
      const st = computeStats(d, reps.filter((r) => String(r.debt_id) === String(d._id)));
      const paid = st.principalRepaid + st.interestPaid;
      if (d.type === "borrowed") { s.totalBorrowed += d.principal_amount; s.repaidByYou += paid; if (d.status === "active") s.borrowedOutstanding += st.totalOutstanding; }
      else { s.totalLent += d.principal_amount; s.collected += paid; if (d.status === "active") s.lentOutstanding += st.totalOutstanding; }
      if (st.displayStatus === "due_soon") s.dueSoon++;
      if (st.displayStatus === "overdue") s.overdue++;
      if (d.status === "settled") s.settled++;
    }
    Object.keys(s).forEach((k) => (s[k] = round(s[k])));
    res.json(s);
  } catch (e) { fail(res, e); }
};

exports.getDebt = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    res.json(withStats(debt, await DebtRepayment.find({ debt_id: debt._id })));
  } catch (e) { fail(res, e); }
};

exports.updateDebt = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    if (debt.status === "cancelled") return res.status(400).json({ message: "Cancelled debts cannot be edited" });
    const data = pick(req.body);
    const hasReps = await DebtRepayment.exists({ debt_id: debt._id });
    // Financial terms are locked once repayments exist, to protect history.
    if (hasReps) ["type", "principal_amount", "interest_rate", "interest_type", "start_date"].forEach((k) => delete data[k]);
    debt.set(data);
    if (debt.interest_type === "none") debt.interest_rate = 0;
    await debt.save();
    res.json(withStats(debt, await DebtRepayment.find({ debt_id: debt._id })));
  } catch (e) { fail(res, e); }
};

exports.deleteDebt = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    if (await DebtRepayment.exists({ debt_id: debt._id })) {
      debt.status = "cancelled"; // keep history
      await debt.save();
      return res.json({ message: "Debt has repayment history, so it was cancelled instead of deleted" });
    }
    await debt.deleteOne();
    res.json({ message: "Debt deleted" });
  } catch (e) { fail(res, e); }
};

exports.getRepayments = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    res.json(await DebtRepayment.find({ debt_id: debt._id }).sort({ payment_date: -1, createdAt: -1 }));
  } catch (e) { fail(res, e); }
};

exports.addRepayment = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    if (debt.status !== "active") return res.status(400).json({ message: `Cannot add repayments to a ${debt.status} debt` });

    const amount = round(Number(req.body.amount));
    const paymentDate = new Date(req.body.payment_date || Date.now());
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Amount must be a positive number" });
    if (isNaN(paymentDate)) return res.status(400).json({ message: "Invalid payment date" });
    if (paymentDate < debt.start_date) return res.status(400).json({ message: "Payment date cannot be before the start date" });
    if (paymentDate > new Date()) return res.status(400).json({ message: "Payment date cannot be in the future" });

    const reps = await DebtRepayment.find({ debt_id: debt._id });
    const stats = computeStats(debt, reps, paymentDate);
    if (amount - stats.totalOutstanding > EPS)
      return res.status(400).json({ message: `Amount exceeds outstanding balance of ₹${stats.totalOutstanding}` });

    const alloc = allocateRepayment(amount, stats);
    const rep = await DebtRepayment.create({
      user_id: uid(req), debt_id: debt._id, amount, payment_date: paymentDate,
      notes: req.body.notes || "", ...alloc,
    });

    const after = computeStats(debt, [...reps, rep], paymentDate);
    if (after.totalOutstanding <= EPS) { debt.status = "settled"; await debt.save(); }
    res.status(201).json({ repayment: rep, debt: withStats(debt, [...reps, rep]) });
  } catch (e) { fail(res, e); }
};

exports.deleteRepayment = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    if (!validId(req.params.repaymentId)) return res.status(400).json({ message: "Invalid repayment id" });
    if (debt.status === "cancelled") return res.status(400).json({ message: "Cancelled debts cannot be changed" });
    const rep = await DebtRepayment.findOneAndDelete({ _id: req.params.repaymentId, debt_id: debt._id, user_id: uid(req) });
    if (!rep) return res.status(404).json({ message: "Repayment not found" });
    if (debt.status === "settled") { debt.status = "active"; await debt.save(); }
    res.json(withStats(debt, await DebtRepayment.find({ debt_id: debt._id })));
  } catch (e) { fail(res, e); }
};

exports.settleDebt = async (req, res) => {
  try {
    const debt = await getOwned(req, res); if (!debt) return;
    const stats = computeStats(debt, await DebtRepayment.find({ debt_id: debt._id }));
    if (debt.status !== "active") return res.status(400).json({ message: `Debt is already ${debt.status}` });
    if (stats.totalOutstanding > EPS) return res.status(400).json({ message: "Debt still has an outstanding balance" });
    debt.status = "settled"; await debt.save();
    res.json(withStats(debt, await DebtRepayment.find({ debt_id: debt._id })));
  } catch (e) { fail(res, e); }
};