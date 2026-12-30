// Run: node --test server/tests/dataManagement.test.js
// Needs: express, bcryptjs, pdfkit (all installed in the project / see README)
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const fd = require("../utils/financeData");
const dm = require("../services/dataExportService");
const importSvc = require("../services/importService");

/* ------------------------------ fake database ------------------------------ */
let seq = 1000;
const oid = () => String(++seq).padStart(24, "0");
function matcher(doc, q) {
  return Object.entries(q).every(([k, cond]) => {
    if (k === "$or") return cond.some((s) => matcher(doc, s));
    const v = doc[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("$gte" in cond && !(v >= cond.$gte)) return false;
      if ("$lt" in cond && !(v < cond.$lt)) return false;
      if ("$in" in cond && !cond.$in.includes(v)) return false;
      return true;
    }
    if (cond === null) return v === null || v === undefined;
    return String(v) === String(cond);
  });
}
const chain = (get) => {
  let out = get();
  const c = { sort() { return c; }, select() { return c; }, limit(n) { out = out.slice(0, n); return c; }, lean() { return Promise.resolve(out); }, then(a, b) { return Promise.resolve(out).then(a, b); } };
  return c;
};
function fakeModel(fields, docs, { failDelete = false } = {}) {
  const calls = [];
  return {
    fields, docs, calls,
    find: (q = {}) => chain(() => docs.filter((d) => matcher(d, q))),
    async deleteMany(filter, opts) {
      if (failDelete) throw new Error("disk error");
      calls.push(opts);
      const keep = docs.filter((d) => !matcher(d, filter));
      const deletedCount = docs.length - keep.length;
      docs.splice(0, docs.length, ...keep);
      return { deletedCount };
    },
    async deleteOne(filter, opts) {
      calls.push(opts);
      const i = docs.findIndex((d) => matcher(d, filter));
      if (i >= 0) docs.splice(i, 1);
      return { deletedCount: i >= 0 ? 1 : 0 };
    },
  };
}
function fakeUser(users) {
  const m = fakeModel(["name", "email", "password"], users);
  m.schema = { path: (p) => (["name", "email", "password"].includes(p) ? {} : null) };
  m.findById = (id) => chain(() => users.filter((u) => String(u._id) === String(id)))
    // resolve to a single doc (or null) like mongoose does
    ;
  const orig = m.findById;
  m.findById = (id) => {
    const c = orig(id);
    const one = users.find((u) => String(u._id) === String(id)) || null;
    c.lean = () => Promise.resolve(one);
    c.then = (a, b) => Promise.resolve(one).then(a, b);
    return c;
  };
  return m;
}

const U1 = "a".repeat(24);
const U2 = "b".repeat(24);
const CAT = oid();
const PW = "secret123";
const NOW = new Date("2026-10-24T06:30:00Z");
const day = (s) => new Date(`${s}T06:30:00Z`); // 12:00 IST

function build({ failBudgetDelete = false } = {}) {
  const users = [{ _id: U1, name: "Vansh", password: bcrypt.hashSync(PW, 4) }, { _id: U2, name: "Other", password: bcrypt.hashSync("zzz", 4) }];
  const txs = [
    { _id: oid(), user_id: U1, type: "income", amount: 50000, date: day("2026-10-01"), category_id: null, description: "Salary, October" },
    { _id: oid(), user_id: U1, type: "expense", amount: 2500, date: day("2026-10-02"), category_id: CAT, description: '=HYPERLINK("http://x")' },
    { _id: oid(), user_id: U1, type: "expense", amount: 99, date: day("2026-09-02"), category_id: CAT, description: 'He said "hi"', payment_method: "upi" },
    { _id: oid(), user_id: U2, type: "income", amount: 777777, date: day("2026-10-03"), category_id: null, description: "SECRET OTHER USER" },
  ];
  const Transaction = fakeModel(["user_id", "type", "amount", "date", "category_id", "account_id", "description", "payment_method"], txs);
  const Budget = fakeModel(["user_id", "limit"], [{ _id: oid(), user_id: U1 }, { _id: oid(), user_id: U1 }, { _id: oid(), user_id: U2 }], { failDelete: failBudgetDelete });
  const Goal = fakeModel(["userId", "target"], [{ _id: oid(), userId: U1 }, { _id: oid(), userId: U2 }]);
  const Category = fakeModel(["name", "user_id"], [{ _id: CAT, name: "Food", user_id: null }, { _id: oid(), name: "Mine", user_id: U1 }]); // default + owned
  const Settings = fakeModel(["key"], [{ _id: oid(), key: "app-wide" }]); // no owner field: must never be touched
  const User = fakeUser(users);
  fd.__setRegistry({ transaction: Transaction, account: fakeModel(["user_id", "name"], []), category: Category });
  dm.__setModelSource({ User, Transaction, Budget, Goal, Category, Settings });
  dm.__setSessionFactory(async () => { throw Object.assign(new Error("no replica set"), { code: 20 }); });
  dm.__resetAttempts();
  return { users, txs, Transaction, Budget, Goal, Category, Settings, User };
}
test.afterEach(() => { fd.__setRegistry(null); dm.__setModelSource(null); dm.__setSessionFactory(null); importSvc.__setBatchModel(null); });

const parseCsv = (s) => s.replace(/^﻿/, "").split("\r\n");

/* ---------------------------------- export --------------------------------- */
test("CSV export: only my rows, BOM, escaping, formula guard, names", async () => {
  build();
  const r = await dm.exportTransactionsCsv(U1, { tzOffset: -330 }, NOW);
  assert.ok(r.csv.startsWith("﻿"));
  const lines = parseCsv(r.csv);
  assert.equal(lines[0], "Date,Type,Category,Account,Amount (INR),Payment method,Description");
  assert.equal(r.count, 3);
  assert.ok(!r.csv.includes("SECRET OTHER USER") && !r.csv.includes("777777"));
  assert.equal(lines[1], '2026-09-02,expense,Food,,99.00,upi,"He said ""hi"""');
  assert.equal(lines[2], '2026-10-01,income,Uncategorised,,50000.00,,"Salary, October"');
  assert.ok(lines[3].endsWith("'=HYPERLINK(\"http://x\")") || lines[3].includes(`"'=HYPERLINK`)); // neutralised
  assert.equal(r.filename, "finpilot-transactions-2026-10-24.csv");
});
test("CSV export: date range, type filter, empty result, bad input", async () => {
  build();
  const oct = await dm.exportTransactionsCsv(U1, { from: "2026-10-01", to: "2026-10-31", tzOffset: -330 }, NOW);
  assert.equal(oct.count, 2);
  assert.equal(oct.filename, "finpilot-transactions-2026-10-01_to_2026-10-31.csv");
  assert.equal((await dm.exportTransactionsCsv(U1, { type: "income", tzOffset: -330 }, NOW)).count, 1);
  const empty = await dm.exportTransactionsCsv(U1, { from: "2020-01-01", to: "2020-01-31", tzOffset: -330 }, NOW);
  assert.equal(empty.count, 0);
  assert.equal(parseCsv(empty.csv).length, 1); // header only
  await assert.rejects(() => dm.exportTransactionsCsv(U1, { from: "2026-10-01" }), /both a start date/);
  await assert.rejects(() => dm.exportTransactionsCsv(U1, { from: "2026-13-01", to: "2026-10-01" }), /valid dates/);
  await assert.rejects(() => dm.exportTransactionsCsv(U1, { from: "2026-10-05", to: "2026-10-01" }), /end date/);
  await assert.rejects(() => dm.exportTransactionsCsv(U1, { type: "x" }), /income or expense/);
});
test("PDF report: valid PDF whose totals match the transactions", async (t) => {
  build();
  const r = await dm.buildReportPdf(U1, { from: "2026-10-01", to: "2026-10-31", tzOffset: -330 }, NOW);
  assert.equal(r.pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(r.filename, "finpilot-report-2026-10-01_to_2026-10-31.pdf");
  let hasTool = true;
  try { execFileSync("pdftotext", ["-v"], { stdio: "ignore" }); } catch (e) { hasTool = e.code !== "ENOENT"; }
  if (!hasTool) return t.diagnostic("pdftotext not installed: skipped text check");
  const f = path.join(os.tmpdir(), `fp-${Date.now()}.pdf`);
  fs.writeFileSync(f, r.pdf);
  const text = execFileSync("pdftotext", ["-layout", f, "-"]).toString();
  fs.unlinkSync(f);
  assert.match(text, /Period: 2026-10-01 to 2026-10-31/);
  assert.match(text, /Total income\s+Rs\. 50,000\.00/);
  assert.match(text, /Total expenses\s+Rs\. 2,500\.00/);
  assert.match(text, /Net cash flow\s+Rs\. 47,500\.00/);
  assert.match(text, /Prepared for: Vansh/);
  assert.doesNotMatch(text, /777,777/);
});
test("PDF report defaults to the current month and rejects bad ranges", async () => {
  build();
  const r = await dm.buildReportPdf(U1, { tzOffset: -330 }, NOW);
  assert.equal(r.filename, "finpilot-report-2026-10-01_to_2026-10-24.pdf");
  await assert.rejects(() => dm.buildReportPdf(U1, { from: "2020-01-01", to: "2026-10-01" }, NOW), /at most/);
});
test("privacy info and import history", async () => {
  build();
  assert.ok(dm.getPrivacyInfo().sections.length >= 4);
  const batches = [{ _id: oid(), user_id: U1, filename: "a.csv", status: "completed", createdAt: new Date(), rowCount: 3, counts: { imported: 3 } }, { _id: oid(), user_id: U2, filename: "b.csv", status: "completed", createdAt: new Date(), rowCount: 1, counts: {} }, { _id: oid(), user_id: U1, filename: "p.csv", status: "preview", createdAt: new Date() }];
  importSvc.__setBatchModel({ find: (q) => chain(() => batches.filter((b) => matcher(b, q))) });
  const h = await dm.getImportHistory(U1);
  assert.equal(h.available, true);
  assert.deepEqual(h.items.map((i) => i.filename), ["a.csv"]);
});

/* -------------------------------- deletion -------------------------------- */
test("wrong password never deletes; 5 wrong attempts lock; success resets", async () => {
  const { users, Transaction } = build();
  for (let i = 0; i < 5; i++) await assert.rejects(() => dm.verifyPassword(U1, "nope"), (e) => e.status === 403);
  await assert.rejects(() => dm.verifyPassword(U1, PW), (e) => e.status === 429); // locked even for the right password
  assert.equal(users.length, 2);
  assert.equal(Transaction.docs.filter((d) => d.user_id === U1).length, 3);
  dm.__resetAttempts();
  await dm.verifyPassword(U1, "nope").catch(() => {});
  await dm.verifyPassword(U1, PW); // resolves
  await assert.rejects(() => dm.verifyPassword(oid(), PW), (e) => e.status === 401); // deleted/unknown user
});
test("deletion removes only this user's records, keeps others and shared data", async () => {
  const { users, Transaction, Budget, Goal, Category, Settings } = build();
  const r = await dm.deleteAccountData(U1);
  assert.equal(r.atomic, false); // fake session threw "no replica set" -> fallback path
  assert.deepEqual(users.map((u) => String(u._id)), [U2]);
  assert.deepEqual(Transaction.docs.map((d) => d.user_id), [U2]);
  assert.equal(Budget.docs.length, 1);
  assert.equal(Goal.docs.length, 1); // owner field named "userId" is found too
  assert.deepEqual(Category.docs.map((c) => c.name), ["Food"]); // shared default category kept, own one deleted
  assert.equal(Settings.docs.length, 1);
  assert.equal(r.counts.Transaction, 3);
  assert.equal(r.counts.User, 1);
});
test("deletion uses a real transaction when the database supports it", async () => {
  const { Transaction, users } = build();
  let ended = false;
  const session = { async withTransaction(fn) { await fn(); }, async endSession() { ended = true; } };
  dm.__setSessionFactory(async () => session);
  const r = await dm.deleteAccountData(U1);
  assert.equal(r.atomic, true);
  assert.ok(ended);
  assert.ok(Transaction.calls.every((o) => o && o.session === session)); // every delete joined the transaction
  assert.equal(users.length, 1);
});
test("failure midway leaves the account in place so the user can retry", async () => {
  const { users } = build({ failBudgetDelete: true });
  await assert.rejects(() => dm.deleteAccountData(U1), /disk error/);
  assert.equal(users.length, 2); // account NOT deleted
});

/* ------------------------------- HTTP layer ------------------------------- */
test("HTTP: auth, validation, downloads, deletion", async (t) => {
  let express;
  try { express = require("express"); } catch { return t.skip("express not installed"); }
  const { users } = build();
  const c = require("../controllers/dataManagementController");
  const app = express();
  app.use(express.json());
  const auth = (req, res, next) => (req.headers["x-user"] ? ((req.user = { _id: req.headers["x-user"] }), next()) : res.status(401).json({ message: "no" }));
  app.use(auth);
  app.get("/export/transactions", c.exportTransactions);
  app.get("/export/report", c.exportReport);
  app.get("/privacy", c.getPrivacyInfo);
  app.delete("/account", c.deleteAccount);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const h = { "x-user": U1, "content-type": "application/json" };
  const del = (body, headers = h) => fetch(`${base}/account`, { method: "DELETE", headers, body: JSON.stringify(body) });
  try {
    for (const p of ["/export/transactions", "/export/report", "/privacy"]) assert.equal((await fetch(base + p)).status, 401);
    assert.equal((await del({ password: PW, confirmation: "DELETE" }, { "content-type": "application/json" })).status, 401);

    const csv = await fetch(`${base}/export/transactions?tzOffset=-330`, { headers: h });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get("content-type"), /text\/csv/);
    assert.match(csv.headers.get("content-disposition"), /attachment; filename="finpilot-transactions-/);
    assert.equal(csv.headers.get("access-control-expose-headers"), "Content-Disposition");
    assert.ok(!(await csv.text()).includes("SECRET OTHER USER"));

    const pdf = await fetch(`${base}/export/report?from=2026-10-01&to=2026-10-31&tzOffset=-330`, { headers: h });
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    assert.equal((await fetch(`${base}/export/report?from=bad&to=bad`, { headers: h })).status, 400);

    assert.equal((await del({ password: PW })).status, 400); // no confirmation
    assert.equal((await del({ password: PW, confirmation: "delete" })).status, 400); // wrong case
    assert.equal((await del({ confirmation: "DELETE" })).status, 400); // no password
    const wrong = await del({ password: "wrong", confirmation: "DELETE" });
    assert.equal(wrong.status, 403);
    assert.equal(users.length, 2);
    const ok = await del({ password: PW, confirmation: "DELETE" });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).data.deleted, true);
    assert.deepEqual(users.map((u) => String(u._id)), [U2]);
    assert.equal((await del({ password: PW, confirmation: "DELETE" })).status, 401); // account is gone
  } finally {
    server.close();
  }
});
