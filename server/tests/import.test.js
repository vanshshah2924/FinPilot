// Run: node --test server/tests/import.test.js
// (needs express + mongoose installed, which your server already has; multer for the HTTP test)
const test = require("node:test");
const assert = require("node:assert/strict");
const fd = require("../utils/financeData");
const iv = require("../utils/importValidation");
const svc = require("../services/importService");

/* ------------------------------ fake database ------------------------------ */
let seq = 0;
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
  const c = {
    sort() { return c; },
    select() { return c; },
    limit(n) { out = out.slice(0, n); return c; },
    lean() { return Promise.resolve(out); },
    then(res, rej) { return Promise.resolve(out).then(res, rej); },
  };
  return c;
};

function fakeModel(fields, docs) {
  return { fields, docs, find: (q = {}) => chain(() => docs.filter((d) => matcher(d, q))) };
}

function makeTx({ required = ["user_id", "amount", "type", "date"], insertFails = false } = {}) {
  const fields = ["user_id", "amount", "type", "date", "category_id", "account_id", "description", "payment_method"];
  const docs = [];
  class Tx {
    constructor(doc) { this.doc = doc; }
    async validate() {
      for (const f of required) {
        if (this.doc[f] === undefined || this.doc[f] === null) throw { errors: { [f]: { message: `Path \`${f}\` is required.` } } };
      }
    }
    static find(q = {}) { return chain(() => docs.filter((d) => matcher(d, q))); }
    static async insertMany(list) {
      if (insertFails) {
        const err = new Error("bulk write failed");
        err.insertedDocs = list.slice(0, 1);
        docs.push(...err.insertedDocs);
        throw err;
      }
      docs.push(...list.map((d) => ({ _id: oid(), ...d })));
      return list;
    }
  }
  Tx.fields = fields;
  Tx.docs = docs;
  Tx.schema = { path: (p) => (fields.includes(p) ? { isRequired: required.includes(p) } : null) };
  return Tx;
}

function fakeBatchModel() {
  const docs = [];
  const apply = (d, update) => {
    Object.assign(d, update.$set || {});
    for (const k of Object.keys(update.$unset || {})) delete d[k];
  };
  return {
    docs,
    async create(doc) { const d = { _id: oid(), createdAt: new Date(), ...structuredClone(doc) }; docs.push(d); return structuredClone(d); },
    findOne: (q) => ({ lean: async () => { const d = docs.find((x) => matcher(x, q)); return d ? structuredClone(d) : null; } }),
    findOneAndUpdate: (q, update) => ({ lean: async () => { const d = docs.find((x) => matcher(x, q)); if (!d) return null; apply(d, update); return structuredClone(d); } }),
    async updateOne(q, update) { const d = docs.find((x) => matcher(x, q)); if (d) apply(d, update); return { matchedCount: d ? 1 : 0 }; },
    async deleteOne(q) { const i = docs.findIndex((x) => matcher(x, q)); if (i >= 0) docs.splice(i, 1); },
    find: (q) => chain(() => docs.filter((d) => matcher(d, q)).sort((a, b) => b.createdAt - a.createdAt).map((d) => structuredClone(d))),
  };
}

const U1 = "a".repeat(24);
const U2 = "b".repeat(24);
const CAT_FOOD = oid();
const CAT_SAL = oid();
const ACC_BANK = oid();

function setup(opts = {}) {
  const Tx = makeTx(opts.tx);
  const Batch = fakeBatchModel();
  fd.__setRegistry({
    transaction: Tx,
    account: fakeModel(["user_id", "name", "type", "balance"], [
      { _id: ACC_BANK, user_id: U1, name: "HDFC Bank", type: "bank", balance: 1000 },
      { _id: oid(), user_id: U2, name: "Other Bank", type: "bank", balance: 1 },
    ]),
    category: fakeModel(["name"], [{ _id: CAT_FOOD, name: "Food" }, { _id: CAT_SAL, name: "Salary" }]),
  });
  svc.__setBatchModel(Batch);
  return { Tx, Batch };
}
test.afterEach(() => { fd.__setRegistry(null); svc.__setBatchModel(null); });

const file = (text, name = "t.csv") => ({ originalname: name, buffer: Buffer.from(text), size: Buffer.byteLength(text) });
const GOOD = [
  "date,description,amount,type,category",
  "2026-10-01,Monthly salary,50000,income,Salary",
  "2026-10-02,Groceries,2500,expense,Food",
  "2026-10-03,Electricity bill,1800,expense,Utilities",
].join("\n");
const TZ = -330;

/* ------------------------------- pure helpers ------------------------------ */
test("CSV parser: quotes, commas, newlines, CRLF", () => {
  const rows = iv.parseCsv('a,b,c\r\n"x, y","He said ""hi""","line1\nline2"\r\n');
  assert.deepEqual(rows[1], ["x, y", 'He said "hi"', "line1\nline2"]);
});
test("CSV parser: delimiter detection and damaged files", () => {
  assert.equal(iv.detectDelimiter("a;b;c\n1;2;3"), ";");
  assert.throws(() => iv.parseCsv('a,b\n"oops,1'), /never closed/);
  const big = "a,b\n" + Array(2100).fill("1,2").join("\n");
  assert.throws(() => iv.parseCsv(big), /more than 2000/);
});
test("amounts", () => {
  assert.equal(iv.parseAmount("₹1,00,000.50").value, 100000.5);
  assert.equal(iv.parseAmount("(500)").negative, true);
  assert.equal(iv.parseAmount("500 Dr").suffixType, "expense");
  assert.equal(iv.parseAmount("-250").negative, true);
  for (const bad of ["abc", "0", "", "1e5", "12.3.4", "1,2,x"]) assert.equal(iv.parseAmount(bad).ok, false, bad);
  assert.equal(iv.parseAmount("5000000000").ok, false);
});
test("dates", () => {
  const now = new Date("2026-10-24T00:00:00Z");
  assert.equal(iv.parseDate("2026-10-05", "DMY", now).iso, "2026-10-05");
  assert.equal(iv.parseDate("05/10/2026", "DMY", now).iso, "2026-10-05");
  assert.equal(iv.parseDate("05/10/2026", "MDY", now).iso, "2026-05-10");
  assert.equal(iv.parseDate("5-Oct-2026", "DMY", now).iso, "2026-10-05");
  assert.equal(iv.parseDate("2026-10-05 14:30:00", "DMY", now).iso, "2026-10-05");
  for (const bad of ["2026-02-30", "31/04/2026", "1990-01-01", "2031-01-01", "yesterday", ""]) assert.equal(iv.parseDate(bad, "DMY", now).ok, false, bad);
  assert.equal(iv.detectDateFormat(["13/01/2026", "02/03/2026"]).format, "DMY");
  assert.equal(iv.detectDateFormat(["01/13/2026"]).format, "MDY");
  assert.equal(iv.detectDateFormat(["01/02/2026"]).ambiguous, true);
});
test("mapping detection and validation", () => {
  const m = iv.detectMapping(["Txn Date", "Narration", "Debit", "Credit", "Balance"]);
  assert.deepEqual([m.date, m.description, m.debit, m.credit, m.amount], [0, 1, 2, 3, null]);
  assert.equal(iv.mappingProblems(iv.detectMapping(["foo", "bar"])).length, 2);
  assert.throws(() => iv.sanitizeMapping({ date: 9 }, 3), /Invalid column/);
  assert.throws(() => iv.sanitizeMapping({ date: 1, amount: 1 }, 3), /only one field/);
  assert.throws(() => iv.sanitizeOptions({ dateFormat: "XYZ" }), /Unsupported/);
  assert.throws(() => iv.sanitizeOptions({ defaultAccountId: "{$ne:1}" }), /Invalid/);
});

/* --------------------------------- upload --------------------------------- */
test("valid CSV: preview counts, nothing saved yet", async () => {
  const { Tx } = setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  assert.equal(p.summary.total, 3);
  assert.equal(p.summary.valid, 3);
  assert.equal(p.rows[2].warnings.length, 1); // "Utilities" not found
  assert.equal(Tx.docs.length, 0);
  assert.equal(p.rows[0].data.category, "Salary");
  assert.equal(p.rows[0].data.categoryId, undefined); // ids never leave the server
});
test("rejects empty, header-only, Excel, PDF, binary", async () => {
  setup();
  await assert.rejects(() => svc.uploadFile(U1, file("")), /empty/);
  await assert.rejects(() => svc.uploadFile(U1, file("date,amount\n")), /header row/);
  await assert.rejects(() => svc.uploadFile(U1, { originalname: "a.csv", buffer: Buffer.from([0x50, 0x4b, 3, 4, 1]) }), /Excel/);
  await assert.rejects(() => svc.uploadFile(U1, { originalname: "a.csv", buffer: Buffer.from("%PDF-1.4 ...") }), /PDF/);
  await assert.rejects(() => svc.uploadFile(U1, { originalname: "a.csv", buffer: Buffer.from([65, 0, 66, 0]) }), /not a plain-text/);
});
test("invalid rows, duplicates in file, bad account, unmapped columns", async () => {
  setup();
  const csv = [
    "date,description,amount,type,account",
    "2026-10-01,Coffee,100,expense,HDFC Bank",
    "2026-10-01,Coffee,100,expense,HDFC Bank",
    "not-a-date,Tea,50,expense,HDFC Bank",
    "2026-10-02,Tea,-5x,expense,HDFC Bank",
    "2026-10-02,Tea,50,refund,HDFC Bank",
    "2026-10-02,Tea,50,expense,Nope Bank",
    "2026-10-02,Tea,50,expense,Other Bank",
  ].join("\n");
  const p = await svc.uploadFile(U1, file(csv), { tzOffset: TZ });
  const st = p.rows.map((r) => r.status);
  assert.deepEqual(st, ["valid", "duplicate_in_file", "invalid", "invalid", "invalid", "invalid", "invalid"]);
  assert.match(p.rows[6].errors[0], /not found in your accounts/); // another user's account is invisible
  const bad = await svc.uploadFile(U1, file("foo,bar\n1,2"));
  assert.equal(bad.rows.length, 0);
  assert.ok(bad.mappingProblems.length);
});

/* --------------------------------- confirm -------------------------------- */
test("confirm saves rows with the right fields and local-noon dates", async () => {
  const { Tx } = setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  const r = await svc.confirmImport(U1, p.batchId, { tzOffset: TZ });
  assert.equal(r.status, "completed");
  assert.equal(r.counts.imported, 3);
  assert.equal(Tx.docs.length, 3);
  const sal = Tx.docs.find((d) => d.description === "Monthly salary");
  assert.equal(sal.user_id, U1);
  assert.equal(sal.type, "income");
  assert.equal(sal.category_id, CAT_SAL);
  assert.equal(sal.date.toISOString(), "2026-10-01T06:30:00.000Z"); // 12:00 IST
  assert.equal(Tx.docs.find((d) => d.description === "Electricity bill").category_id, undefined);
});
test("repeated and concurrent confirm never double-import", async () => {
  const { Tx } = setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  const [a, b] = await Promise.allSettled([svc.confirmImport(U1, p.batchId, { tzOffset: TZ }), svc.confirmImport(U1, p.batchId, { tzOffset: TZ })]);
  assert.equal(Tx.docs.length, 3);
  const results = [a, b];
  assert.ok(results.some((x) => x.status === "fulfilled"));
  const again = await svc.confirmImport(U1, p.batchId, { tzOffset: TZ });
  assert.equal(again.alreadyProcessed, true);
  assert.equal(Tx.docs.length, 3);
});
test("a second import of the same file is flagged as duplicates and skipped", async () => {
  const { Tx } = setup();
  const p1 = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  await svc.confirmImport(U1, p1.batchId, { tzOffset: TZ });
  const p2 = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  assert.equal(p2.summary.duplicateExisting, 3);
  await assert.rejects(() => svc.confirmImport(U1, p2.batchId, { tzOffset: TZ }), /nothing to import/i);
  assert.equal(Tx.docs.length, 3);
  const still = await svc.getPreview(U1, p2.batchId, { tzOffset: TZ });
  assert.equal(still.status, "preview"); // batch stays usable
  const forced = await svc.confirmImport(U1, p2.batchId, { includeDuplicates: true, tzOffset: TZ });
  assert.equal(forced.counts.imported, 3);
});
test("excluded rows are skipped and counted; garbage exclusions ignored", async () => {
  const { Tx } = setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  const r = await svc.confirmImport(U1, p.batchId, { excludeRows: [2, "x", -1, null, 99], tzOffset: TZ });
  assert.equal(r.counts.skippedByUser, 1);
  assert.equal(r.counts.imported, 2);
  assert.equal(Tx.docs.length, 2);
});
test("invalid rows are never saved and are reported", async () => {
  const { Tx } = setup();
  const csv = "date,description,amount,type\n2026-10-01,Ok,10,expense\nbad,Bad,10,expense\n2026-10-02,Neg,0,expense";
  const p = await svc.uploadFile(U1, file(csv), { tzOffset: TZ });
  const r = await svc.confirmImport(U1, p.batchId, { tzOffset: TZ });
  assert.equal(Tx.docs.length, 1);
  assert.equal(r.counts.invalid, 2);
  assert.equal(r.errorSummary.length, 2);
});
test("schema-required account: rows invalid until a default account is chosen", async () => {
  const { Tx } = setup({ tx: { required: ["user_id", "amount", "type", "date", "account_id"] } });
  let p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  assert.equal(p.summary.valid, 0);
  assert.match(p.rows[0].errors[0], /account is required/);
  p = await svc.updateSettings(U1, p.batchId, { options: { defaultAccountId: ACC_BANK } }, { tzOffset: TZ });
  assert.equal(p.summary.valid, 3);
  await svc.confirmImport(U1, p.batchId, { tzOffset: TZ });
  assert.ok(Tx.docs.every((d) => d.account_id === ACC_BANK));
});
test("another user's account cannot be used as default", async () => {
  setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  const otherAcc = fd.loadModel("account").docs.find((d) => d.user_id === U2)._id;
  const r = await svc.updateSettings(U1, p.batchId, { options: { defaultAccountId: otherAcc } }, { tzOffset: TZ });
  assert.equal(r.options.defaultAccountId, null);
});
test("partial database failure is reported honestly", async () => {
  const { Tx } = setup({ tx: { insertFails: true } });
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  const r = await svc.confirmImport(U1, p.batchId, { tzOffset: TZ });
  assert.equal(r.status, "partial");
  assert.equal(r.counts.imported, 1);
  assert.equal(r.counts.failed, 2);
  assert.equal(Tx.docs.length, 1);
});
test("no type column: sign of amount, debit/credit columns, forced type", async () => {
  setup();
  const signed = await svc.uploadFile(U1, file("date,narration,amount\n2026-10-01,Pay,1000\n2026-10-02,Shop,-300"), { tzOffset: TZ });
  assert.deepEqual(signed.rows.map((r) => r.data.type), ["income", "expense"]);
  const split = await svc.uploadFile(U1, file("Date,Narration,Debit,Credit\n01/10/2026,Rent,9000,\n02/10/2026,Salary,,50000\n03/10/2026,Both,1,1"), { tzOffset: TZ });
  assert.deepEqual(split.rows.map((r) => r.data.type || r.status), ["expense", "income", "invalid"]);
  const forced = await svc.updateSettings(U1, signed.batchId, { options: { typeMode: "expense" } }, { tzOffset: TZ });
  assert.deepEqual(forced.rows.map((r) => r.data.type), ["expense", "expense"]);
});

/* -------------------------- isolation and history ------------------------- */
test("other users cannot read, change, confirm or cancel a batch", async () => {
  setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  await assert.rejects(() => svc.getPreview(U2, p.batchId), /not found/i);
  await assert.rejects(() => svc.updateSettings(U2, p.batchId, { options: {} }), /not found/i);
  await assert.rejects(() => svc.confirmImport(U2, p.batchId, {}), /not found/i);
  await assert.rejects(() => svc.cancelPreview(U2, p.batchId), /not found/i);
});
test("history lists only the user's finished imports", async () => {
  setup();
  const a = await svc.uploadFile(U1, file(GOOD, "one.csv"), { tzOffset: TZ });
  await svc.uploadFile(U1, file(GOOD, "pending.csv"), { tzOffset: TZ }); // stays preview
  await svc.confirmImport(U1, a.batchId, { tzOffset: TZ });
  const b = await svc.uploadFile(U2, file(GOOD, "theirs.csv"), { tzOffset: TZ });
  await svc.confirmImport(U2, b.batchId, { tzOffset: TZ });
  const h = await svc.listHistory(U1);
  assert.deepEqual(h.map((x) => x.filename), ["one.csv"]);
  assert.equal(h[0].counts.imported, 3);
  assert.equal(h[0].rawRows, undefined);
  await assert.rejects(() => svc.getHistoryItem(U1, b.batchId), /not found/i);
});
test("expired previews are refused", async () => {
  const { Batch } = setup();
  const p = await svc.uploadFile(U1, file(GOOD), { tzOffset: TZ });
  Batch.docs[0].expiresAt = new Date(Date.now() - 1000);
  await assert.rejects(() => svc.confirmImport(U1, p.batchId, {}), /expired/);
});

/* ------------------------------- HTTP layer ------------------------------- */
test("HTTP: upload limits, type checks, auth and full flow", async (t) => {
  let express;
  try { express = require("express"); require("multer"); } catch { return t.skip("express/multer not installed"); }
  setup();
  const { uploadCsv } = require("../middleware/uploadMiddleware");
  const c = require("../controllers/importController");
  const app = express();
  app.use(express.json());
  const auth = (req, res, next) => (req.headers["x-user"] ? ((req.user = { _id: req.headers["x-user"] }), next()) : res.status(401).json({ message: "no" }));
  app.post("/up", auth, uploadCsv, c.upload);
  app.post("/:id/confirm", auth, c.confirm);
  app.get("/:id", auth, c.getOne);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (name, content, user = U1, type = "text/csv") => {
    const f = new FormData();
    f.append("file", new Blob([content], { type }), name);
    return fetch(`${base}/up?tzOffset=-330`, { method: "POST", body: f, headers: user ? { "x-user": user } : {} });
  };
  try {
    assert.equal((await post("a.csv", GOOD, null)).status, 401);
    assert.equal((await post("a.exe", GOOD)).status, 415);
    assert.equal((await post("a.csv", GOOD, U1, "image/png")).status, 415);
    const big = await post("big.csv", "a,b\n" + "x".repeat(5 * 1024 * 1024 + 10));
    assert.equal(big.status, 413);
    const ok = await post("ok.csv", GOOD);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.data.summary.valid, 3);
    assert.equal(body.data._internalRows, undefined);
    const id = body.data.batchId;
    assert.equal((await fetch(`${base}/not-an-id/confirm`, { method: "POST", headers: { "x-user": U1, "content-type": "application/json" }, body: "{}" })).status, 400);
    assert.equal((await fetch(`${base}/${id}`, { headers: { "x-user": U2 } })).status, 404);
    const conf = await fetch(`${base}/${id}/confirm?tzOffset=-330`, { method: "POST", headers: { "x-user": U1, "content-type": "application/json" }, body: JSON.stringify({ excludeRows: [] }) });
    assert.equal(conf.status, 200);
    assert.equal((await conf.json()).data.counts.imported, 3);
  } finally {
    server.close();
  }
});
