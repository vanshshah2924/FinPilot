const cron = require('node-cron');
const { processDueRules } = require('../services/recurringTransactionService');

let started = false;
let running = false;

async function run() {
  if (running) return; // never overlap runs
  running = true;
  try {
    const n = await processDueRules();
    if (n) console.log(`[recurring] generated ${n} transaction(s)`);
  } catch (e) {
    console.error('[recurring] job error:', e.message);
  } finally {
    running = false;
  }
}

function startRecurringTransactionJob() {
  if (started) return; // start only once
  started = true;
  run(); // catch up on missed occurrences right after startup
  cron.schedule('*/10 * * * *', run); // every 10 minutes
  console.log('[recurring] scheduler started');
}

module.exports = { startRecurringTransactionJob };
