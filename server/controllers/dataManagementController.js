const svc = require("../services/dataExportService");
const { currentUserId } = require("../utils/resolveAuth");

function wrap(fn) {
  return async (req, res) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ success: false, message: "Not authorised" });
      await fn(req, res, userId);
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error("[data-management]", err);
      res.status(status).json({ success: false, message: err.status ? err.message : "Something went wrong. Please try again." });
    }
  };
}

function sendFile(res, { filename, type, body }) {
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Disposition", `attachment; filename="${filename.replace(/[^\w.\-]/g, "_")}"`);
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition"); // lets the browser app read the file name
  res.setHeader("Cache-Control", "no-store");
  res.send(body);
}

exports.exportTransactions = wrap(async (req, res, userId) => {
  const { filename, csv } = await svc.exportTransactionsCsv(userId, req.query);
  sendFile(res, { filename, type: "text/csv; charset=utf-8", body: csv });
});

exports.exportReport = wrap(async (req, res, userId) => {
  const { filename, pdf } = await svc.buildReportPdf(userId, req.query);
  sendFile(res, { filename, type: "application/pdf", body: pdf });
});

exports.getImportHistory = wrap(async (req, res, userId) => {
  res.json({ success: true, data: await svc.getImportHistory(userId) });
});

exports.getPrivacyInfo = wrap(async (req, res) => {
  res.json({ success: true, data: svc.getPrivacyInfo() });
});

exports.deleteAccount = wrap(async (req, res, userId) => {
  const { password, confirmation } = req.body || {};
  if (confirmation !== "DELETE") return res.status(400).json({ success: false, message: 'Type DELETE to confirm.' });
  if (typeof password !== "string" || !password) return res.status(400).json({ success: false, message: "Enter your password to continue." });

  await svc.verifyPassword(userId, password);
  const result = await svc.deleteAccountData(userId);
  res.json({ success: true, data: { deleted: true, atomic: result.atomic, counts: result.counts } });
});
