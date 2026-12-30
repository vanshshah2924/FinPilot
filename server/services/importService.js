
const crypto = require('crypto');
const { parse } = require('csv-parse/sync');

const {
  parseBankMetadata,
  normalizeDate,
} = require('./bankMetadataParser');

const MAX_ROWS = 5000;
const MAX_DESCRIPTION = 200;

// Balance updates are handled by importController.saveBatch().
// Keep false to prevent double balance updates.
const UPDATE_ACCOUNT_BALANCE = false;
const ACCOUNT_BALANCE_FIELD = 'balance';

// ==========================================
// SUPPORTED IMPORT FIELDS
// ==========================================

const FIELDS = [
  'date',
  'description',
  'amount',
  'debit',
  'credit',
  'type',
  'category',
  'payment_method',
  'source_account',
  'destination_account',
  'instrument_number',
];

const REQUIRED_FIELDS = [
  'date',
  'description',
  'amount',
];

// ==========================================
// AUTOMATIC COLUMN DETECTION
// ==========================================

const SYNONYMS = {
  date: [
    'date',
    'transaction date',
    'txn date',
    'value date',
    'posting date',
    'tran date',
    'transaction dt',
    'booking date',
  ],

  description: [
    'description',
    'narration',
    'details',
    'particulars',
    'memo',
    'remarks',
    'note',
    'notes',
    'transaction particulars',
    'transaction description',
  ],

  amount: [
    'amount',
    'amt',
    'transaction amount',
    'value',
  ],

  debit: [
    'debit',
    'debit amount',
    'withdrawal',
    'withdrawals',
    'withdrawal amount',
    'withdrawal amt',
    'debit amt',
    'dr amount',
  ],

  credit: [
    'credit',
    'credit amount',
    'deposit',
    'deposits',
    'deposit amount',
    'deposit amt',
    'credit amt',
    'cr amount',
  ],

  type: [
    'type',
    'transaction type',
    'dr/cr',
    'cr/dr',
    'debit/credit',
  ],

  category: [
    'category',
    'category name',
  ],

  payment_method: [
    'payment method',
    'payment mode',
    'method',
    'mode',
  ],

  source_account: [
    'source account',
    'from account',
    'debit account',
    'transfer from',
    'sender account',
  ],

  // FINPILOT INSTRUMENT COLUMN SUPPORT

  instrument_number: [
    'instrument no / cheque no',
    'instrument no/cheque no',
    'instrument no / cheque number',
    'instrument no/ cheque no',
    'instrument no /cheque no',
    'instrument number',
    'instrument no',
    'cheque number',
    'cheque no',
    'check number',
    'check no',
    'chq no',
    'chq number',
  ],

  destination_account: [
    'destination account',
    'to account',
    'credit account',
    'transfer to',
    'receiver account',
  ],
};

const normHeader = (h) =>
  String(h)
    .toLowerCase()
    .replace(/\b(?:inr|rs)\b|₹/gi, '')
    .replace(/[()._\s]+/g, ' ')
    .trim();

// ==========================================
// CURRENT DATE IN INDIA
// ==========================================

function getTodayIndia() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

// ==========================================
// SMART CSV PARSING
// ==========================================

function parseCsv(buffer) {
  const text = buffer.toString('utf8');

  if (!text.trim()) {
    throw new Error('The file is empty.');
  }

  let records;
  let headerIndex = -1;

  // Support comma, semicolon and tab delimiters.
  for (const delimiter of [',', ';', '\t']) {
    let candidate;

    try {
      candidate = parse(text, {
        bom: true,
        delimiter,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
        info: true,
      });
    } catch {
      continue;
    }

    // Search the first 100 records for the
    // actual transaction table header.
    const index = candidate
      .slice(0, 100)
      .findIndex(({ record }) => {
        const mapping = suggestMapping(record);

        return (
          mapping.date &&
          mapping.description &&
          (
            mapping.amount ||
            mapping.debit ||
            mapping.credit
          )
        );
      });

    if (index >= 0) {
      records = candidate;
      headerIndex = index;
      break;
    }

    if (!records && delimiter === ',') {
      records = candidate;
    }
  }

  if (!records || !records.length) {
    throw new Error('Malformed or empty CSV.');
  }

  // Preserve manual mapping for unfamiliar CSV files.
  if (headerIndex < 0) {
    headerIndex = 0;
  }

  const headers = records[headerIndex].record.map(
    (header) => String(header).trim()
  );

  // Remove trailing empty columns.
  while (
    headers.length &&
    !headers.at(-1)
  ) {
    headers.pop();
  }

  if (
    !headers.length ||
    headers.some((header) => !header)
  ) {
    throw new Error(
      'Every column needs a header name.'
    );
  }

  if (
    new Set(headers.map(normHeader)).size !==
    headers.length
  ) {
    throw new Error(
      'Duplicate column headers found.'
    );
  }

  // Prevent unsafe object property names.
  if (
    headers.some((header) =>
      [
        '__proto__',
        'constructor',
        'prototype',
      ].includes(header)
    )
  ) {
    throw new Error('Unsafe column name.');
  }

  // All rows above the transaction table
  // may contain bank account information.
  const preamble = records
    .slice(0, headerIndex)
    .map((row) => row.record);

  const footer = [];
  const rows = [];

  for (
    const { record, info }
    of records.slice(headerIndex + 1)
  ) {
    // Ignore empty rows.
    if (
      record.every(
        (value) => !String(value).trim()
      )
    ) {
      continue;
    }

    const first = String(
      record.find(
        (value) => String(value).trim()
      ) || ''
    ).trim();

    // Extract closing balance footer separately.
    if (
      /^(?:closing balance|ending balance|balance carried forward)(?:\s*[:=]|$)/i.test(
        first
      )
    ) {
      footer.push(record);
      continue;
    }

    if (
      record.length > headers.length &&
      record
        .slice(headers.length)
        .some((value) => String(value).trim())
    ) {
      throw new Error(
        `Unexpected extra columns near line ${info.lines}.`
      );
    }

    if (rows.length >= MAX_ROWS) {
      throw new Error(
        `Too many rows (max ${MAX_ROWS} per import).`
      );
    }

    const data = Object.fromEntries(
      headers.map((header, index) => [
        header,
        record[index] ?? '',
      ])
    );

    rows.push({
      n: info.lines,
      data,
    });
  }

  if (!rows.length) {
    throw new Error(
      'The file has headers but no data rows.'
    );
  }

  // Automatically extract bank metadata.
  const metadata = parseBankMetadata(
    preamble,
    {
      footerText: footer,
    }
  );

  return {
    headers,
    rows,
    metadata,

    fileHash: crypto
      .createHash('sha256')
      .update(buffer)
      .digest('hex'),
  };
}

// ==========================================
// AUTOMATIC COLUMN MAPPING
// ==========================================

function suggestMapping(headers) {
  const mapping = {};
  const used = new Set();

  FIELDS.forEach((field) => {
    const hit = headers.find(
      (header) =>
        !used.has(header) &&
        SYNONYMS[field].includes(
          normHeader(header)
        )
    );

    if (hit) {
      mapping[field] = hit;
      used.add(hit);
    }
  });

  // Separate debit and credit columns
  // take priority over a generic amount column.
  if (mapping.debit || mapping.credit) {
    delete mapping.amount;
  }

  return mapping;
}

// ==========================================
// COLUMN MAPPING VALIDATION
// ==========================================

function validateMapping(mapping, headers) {
  if (
    !mapping ||
    typeof mapping !== 'object' ||
    Array.isArray(mapping)
  ) {
    return 'Column mapping is required.';
  }

  for (const field of REQUIRED_FIELDS) {
    if (
      field === 'amount' &&
      (mapping.debit || mapping.credit)
    ) {
      continue;
    }

    if (!mapping[field]) {
      return `Please map a column for "${field}".`;
    }
  }

  for (
    const [field, header]
    of Object.entries(mapping)
  ) {
    if (!FIELDS.includes(field)) {
      return `Unknown field "${field}".`;
    }

    if (
      header &&
      !headers.includes(header)
    ) {
      return `Column "${header}" does not exist in the file.`;
    }
  }

  if (
    mapping.amount &&
    (mapping.debit || mapping.credit)
  ) {
    return 'Choose Amount or Debit/Credit columns, not both.';
  }

  const chosen = Object
    .values(mapping)
    .filter(Boolean);

  if (
    new Set(chosen).size !== chosen.length
  ) {
    return 'A column can only be mapped to one field.';
  }

  return null;
}

// ==========================================
// TRANSACTION DATE PARSER
// ==========================================

function parseDate(raw, format = 'auto') {
  const s = String(raw || '').trim();

  if (!s) {
    return {
      error: 'Date is required',
    };
  }

  // Support dates such as 01-Nov-2026.
  if (
    /^\d{1,2}[\s-]+[A-Za-z]{3,9}[\s-]+\d{4}$/.test(s)
  ) {
    const iso = normalizeDate(s);

    if (
      iso &&
      Number(iso.slice(0, 4)) >= 1990
    ) {
      return {
        value: new Date(
          iso + 'T00:00:00Z'
        ),
        iso,
      };
    }

    return {
      error: `Invalid date "${s}"`,
    };
  }

  let y;
  let m;
  let d;

  // YYYY-MM-DD with optional time.
  let mt = s.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/
  );

  if (mt) {
    y = +mt[1];
    m = +mt[2];
    d = +mt[3];
  } else {
    // DD/MM/YYYY, MM/DD/YYYY,
    // DD-MM-YYYY and DD.MM.YYYY.
    mt = s.match(
      /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/
    );

    if (!mt) {
      return {
        error: `Unrecognised date "${s}"`,
      };
    }

    const a = +mt[1];
    const b = +mt[2];

    y = +mt[3];

    let order = format;

    if (order === 'auto') {
      if (a > 12) {
        order = 'dmy';
      } else if (b > 12) {
        order = 'mdy';
      } else {
        return {
          error:
            `Ambiguous date "${s}" — choose a date format`,
        };
      }
    }

    if (order === 'dmy') {
      d = a;
      m = b;
    } else {
      m = a;
      d = b;
    }
  }

  const dt = new Date(
    Date.UTC(y, m - 1, d)
  );

  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d ||
    y < 1990 ||
    y > 2100
  ) {
    return {
      error: `Invalid date "${s}"`,
    };
  }

  return {
    value: dt,
    iso: dt.toISOString().slice(0, 10),
  };
}

// ==========================================
// TRANSACTION AMOUNT PARSER
// ==========================================

function parseAmount(raw) {
  let s = String(raw ?? '').trim();

  if (!s) {
    return {
      error: 'Amount is required',
    };
  }

  let negative = false;

  // Support negative values in parentheses.
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }

  // Remove Indian currency symbols.
  s = s
    .replace(/₹|rs\.?|inr/gi, '')
    .replace(/\s/g, '');

  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  if (
    !/^(\d+|\d{1,3}(,\d{2,3})+)(\.\d{1,2})?$/.test(s)
  ) {
    return {
      error: `Invalid amount "${raw}"`,
    };
  }

  const value = parseFloat(
    s.replace(/,/g, '')
  );

  if (
    !(value > 0) ||
    !Number.isFinite(value)
  ) {
    return {
      error: 'Amount must be greater than 0',
    };
  }

  return {
    value,
    negative,
  };
}

// ==========================================
// TRANSACTION TYPE NORMALIZATION
// ==========================================

const TYPE_MAP = {
  income: 'income',
  credit: 'income',
  cr: 'income',
  deposit: 'income',
  salary: 'income',

  expense: 'expense',
  debit: 'expense',
  dr: 'expense',
  withdrawal: 'expense',

  transfer: 'transfer',
  trf: 'transfer',
  'fund transfer': 'transfer',
  'account transfer': 'transfer',
  'internal transfer': 'transfer',
  'bank transfer': 'transfer',
  'own account transfer': 'transfer',
};

const normalizeType = (raw) =>
  TYPE_MAP[
    String(raw || '')
      .trim()
      .toLowerCase()
  ] || null;

// ==========================================
// PAYMENT METHOD NORMALIZATION
// ==========================================

const PAYMENT_MAP = {
  cash: 'cash',
  upi: 'upi',

  'debit card': 'debit_card',
  debit: 'debit_card',
  debit_card: 'debit_card',

  'credit card': 'credit_card',
  credit: 'credit_card',
  credit_card: 'credit_card',

  'bank transfer': 'bank_transfer',
  bank_transfer: 'bank_transfer',
  neft: 'bank_transfer',
  imps: 'bank_transfer',
  rtgs: 'bank_transfer',

  'net banking': 'net_banking',
  netbanking: 'net_banking',
  net_banking: 'net_banking',

  other: 'other',
};

const normalizePayment = (raw) =>
  PAYMENT_MAP[
    String(raw || '')
      .trim()
      .toLowerCase()
  ] || 'other';

// ==========================================
// TRANSACTION ROW VALIDATION
// ==========================================

function buildResults(
  rows,
  mapping,
  dateFormat = 'auto'
) {
  const hasType = !!mapping.type;
  const today = getTodayIndia();

  return rows.map(({ n, data }) => {
    const get = (field) =>
      mapping[field]
        ? String(
            data[mapping[field]] ?? ''
          ).trim()
        : '';

    const errors = [];

    // --------------------------------------
    // Validate transaction date
    // --------------------------------------

    const d = parseDate(
      get('date'),
      dateFormat
    );

    if (d.error) {
      errors.push(d.error);
    } else if (d.iso > today) {
      errors.push(
        'Future-dated transactions are not allowed. Please select today or an earlier date.'
      );
    }

    // --------------------------------------
    // Validate description
    // --------------------------------------

    const description = get('description');

    const rawInstrument = get(
      'instrument_number'
    );

    const instrumentNumber =
      /^\d{1,20}$/.test(rawInstrument) &&
      /[1-9]/.test(rawInstrument)
        ? rawInstrument
        : null;

    if (!description) {
      errors.push(
        'Description is required'
      );
    } else if (
      description.length > MAX_DESCRIPTION
    ) {
      errors.push(
        `Description is longer than ${MAX_DESCRIPTION} characters`
      );
    }

    // --------------------------------------
    // Separate debit and credit support
    // --------------------------------------

    const split = Boolean(
      mapping.debit || mapping.credit
    );

    const side = (field) => {
      const raw = get(field);

      if (
        !raw ||
        /^[-–—]$/.test(raw) ||
        /^0+(?:\.0+)?$/.test(raw)
      ) {
        return {
          value: 0,
        };
      }

      const parsed = parseAmount(raw);

      return parsed.negative
        ? {
            error:
              'Debit and credit values must be positive',
          }
        : parsed;
    };

    const debit = split
      ? side('debit')
      : {};

    const credit = split
      ? side('credit')
      : {};

    let a;

    if (split) {
      if (debit.error || credit.error) {
        a = {
          error:
            debit.error || credit.error,
        };
      } else if (
        Boolean(debit.value) ===
        Boolean(credit.value)
      ) {
        a = {
          error:
            'Exactly one debit or credit must be positive',
        };
      } else {
        a = {
          value:
            debit.value || credit.value,

          negative:
            Boolean(debit.value),
        };
      }
    } else {
      a = parseAmount(
        get('amount')
      );
    }

    if (a.error) {
      errors.push(a.error);
    }

    // --------------------------------------
    // Determine transaction type
    // --------------------------------------

    let type = null;

    if (split && !a.error) {
      type = a.negative
        ? 'expense'
        : 'income';

      if (
        hasType &&
        get('type') &&
        normalizeType(get('type')) !== type
      ) {
        errors.push(
          'Type conflicts with debit/credit columns'
        );
      }
    } else if (hasType) {
      type = normalizeType(
        get('type')
      );

      if (!type) {
        errors.push(
          `Unsupported type "${get('type')}" (use income, expense or transfer)`
        );
      }

      if (!a.error && a.negative) {
        errors.push(
          'Amount must be positive when a Type column is mapped'
        );
      }
    } else if (!a.error) {
      type = a.negative
        ? 'expense'
        : 'income';
    }

    // --------------------------------------
    // Existing transfer functionality
    // --------------------------------------

    const sourceAccount = get(
      'source_account'
    );

    const destinationAccount = get(
      'destination_account'
    );

    if (type === 'transfer') {
      if (!sourceAccount) {
        errors.push(
          'Source Account is required for a transfer'
        );
      }

      if (!destinationAccount) {
        errors.push(
          'Destination Account is required for a transfer'
        );
      }

      if (
        sourceAccount &&
        destinationAccount &&
        sourceAccount.toLowerCase() ===
          destinationAccount.toLowerCase()
      ) {
        errors.push(
          'Source and destination accounts must be different'
        );
      }
    }

    // --------------------------------------
    // Return normalized transaction
    // --------------------------------------

    return {
      n,

      status: errors.length
        ? 'invalid'
        : 'valid',

      errors,

      data: {
        date:
          d.iso || get('date'),

        description,

        instrument_number:
          instrumentNumber,

        amount:
          a.value ?? get('amount'),

        type:
          type || get('type'),

        category:
          get('category'),

        payment_method:
          normalizePayment(
            get('payment_method')
          ),

        source_account:
          sourceAccount,

        destination_account:
          destinationAccount,
      },

      _date:
        d.value || null,
    };
  });
}

// ==========================================
// DUPLICATE DETECTION HELPERS
// ==========================================

const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const dupKey = (
  iso,
  amount,
  type,
  description,
  source,
  destination
) =>
  [
    iso,
    Number(amount).toFixed(2),
    type,
    normalizeText(description),
    source || '',
    destination || '',
  ].join('|');

// ==========================================
// DUPLICATE TRANSACTION DETECTION
// ==========================================

async function markDuplicates(
  results,
  userId,
  accountId
) {
  const Transaction = require(
    '../models/Transaction'
  );

  const validRows = results.filter(
    (row) => row.status === 'valid'
  );

  if (!validRows.length) {
    return results;
  }

  const seen = new Set();

  // --------------------------------------
  // Detect duplicates within uploaded file
  // --------------------------------------

  validRows.forEach((row) => {
    const isTransfer =
      row.data.type === 'transfer';

    const source = isTransfer
      ? String(
          row.data.source_account_id ||
          normalizeText(
            row.data.source_account
          )
        )
      : String(accountId || '');

    const destination = isTransfer
      ? String(
          row.data.destination_account_id ||
          normalizeText(
            row.data.destination_account
          )
        )
      : '';

    const key = dupKey(
      row.data.date,
      row.data.amount,
      row.data.type,
      row.data.description,
      source,
      destination
    );

    if (seen.has(key)) {
      row.status = 'duplicate';
      row.duplicateOf = 'file';
    } else {
      seen.add(key);
    }
  });

  const remaining = validRows.filter(
    (row) => row.status === 'valid'
  );

  if (!remaining.length) {
    return results;
  }

  const dates = remaining
    .map((row) => row._date)
    .filter(Boolean)
    .map((date) => date.getTime());

  if (!dates.length) {
    return results;
  }

  const min = new Date(
    Math.min(...dates)
  );

  const max = new Date(
    Math.max(...dates) + 86400000 - 1
  );

  const accountIds = new Set();

  if (accountId) {
    accountIds.add(
      String(accountId)
    );
  }

  remaining.forEach((row) => {
    if (row.data.source_account_id) {
      accountIds.add(
        String(
          row.data.source_account_id
        )
      );
    }

    if (
      row.data.destination_account_id
    ) {
      accountIds.add(
        String(
          row.data.destination_account_id
        )
      );
    }
  });

  const accountObjectIds = [
    ...accountIds,
  ].filter((id) =>
    /^[a-f\d]{24}$/i.test(id)
  );

  // No existing account to compare against.
  if (!accountObjectIds.length) {
    return results;
  }

  // --------------------------------------
  // Find existing database transactions
  // --------------------------------------

  const existing = await Transaction.find({
    user_id: userId,

    transaction_date: {
      $gte: min,
      $lte: max,
    },

    $or: [
      {
        account_id: {
          $in: accountObjectIds,
        },
      },
      {
        transfer_account_id: {
          $in: accountObjectIds,
        },
      },
    ],
  })
    .select(
      'transaction_date amount type description account_id transfer_account_id'
    )
    .lean();

  const existingKeys = new Set(
    existing.map((transaction) => {
      const isTransfer =
        transaction.type === 'transfer';

      return dupKey(
        transaction.transaction_date
          .toISOString()
          .slice(0, 10),

        transaction.amount,

        transaction.type,

        transaction.description,

        String(
          transaction.account_id
        ),

        isTransfer
          ? String(
              transaction.transfer_account_id ||
              ''
            )
          : ''
      );
    })
  );

  // --------------------------------------
  // Mark existing duplicates
  // --------------------------------------

  remaining.forEach((row) => {
    if (row.status !== 'valid') {
      return;
    }

    const isTransfer =
      row.data.type === 'transfer';

    const source = isTransfer
      ? String(
          row.data.source_account_id || ''
        )
      : String(accountId || '');

    const destination = isTransfer
      ? String(
          row.data.destination_account_id ||
          ''
        )
      : '';

    const key = dupKey(
      row.data.date,
      row.data.amount,
      row.data.type,
      row.data.description,
      source,
      destination
    );

    if (existingKeys.has(key)) {
      row.status = 'duplicate';
      row.duplicateOf = 'existing';
    }
  });

  return results;
}

// ==========================================
// IMPORT SUMMARY
// ==========================================

const summarize = (results) => ({
  total: results.length,

  valid: results.filter(
    (row) => row.status === 'valid'
  ).length,

  invalid: results.filter(
    (row) => row.status === 'invalid'
  ).length,

  duplicate: results.filter(
    (row) => row.status === 'duplicate'
  ).length,

  transfers: results.filter(
    (row) =>
      row.data.type === 'transfer' &&
      row.status === 'valid'
  ).length,
});

// Remove internal date object before
// sending rows to the frontend.

const toClientRows = (results) =>
  results.map(
    ({ _date, ...rest }) => rest
  );

// ==========================================
// LEGACY ACCOUNT BALANCE HELPER
// ==========================================

async function applyBalances(
  userId,
  docs
) {
  if (
    !UPDATE_ACCOUNT_BALANCE ||
    !docs.length
  ) {
    return;
  }

  const Account = require(
    '../models/Account'
  );

  const delta = {};

  docs.forEach((doc) => {
    const sourceId = String(
      doc.account_id
    );

    if (doc.type === 'income') {
      delta[sourceId] =
        (delta[sourceId] || 0) +
        doc.amount;
    } else if (
      doc.type === 'expense'
    ) {
      delta[sourceId] =
        (delta[sourceId] || 0) -
        doc.amount;
    } else if (
      doc.type === 'transfer' &&
      doc.transfer_account_id
    ) {
      const destinationId = String(
        doc.transfer_account_id
      );

      delta[sourceId] =
        (delta[sourceId] || 0) -
        doc.amount;

      delta[destinationId] =
        (delta[destinationId] || 0) +
        doc.amount;
    }
  });

  await Promise.all(
    Object.entries(delta).map(
      ([id, value]) =>
        Account.updateOne(
          {
            _id: id,
            user_id: userId,
          },
          {
            $inc: {
              [ACCOUNT_BALANCE_FIELD]:
                value,
            },
          }
        )
    )
  );
}

// ==========================================
// DOWNLOADABLE CSV TEMPLATE
// ==========================================

const TEMPLATE_CSV =
  'Date,Description,Amount,Type,Category,Payment Method,Source Account,Destination Account\r\n' +
  '2026-10-01,Salary,50000,income,Salary,bank_transfer,,\r\n' +
  '2026-10-03,Grocery shopping,2450.50,expense,Food,upi,,\r\n' +
  '2026-10-05,Account transfer,5000,transfer,,bank_transfer,Main Account,Savings Account\r\n';

// ==========================================
// MODULE EXPORTS
// ==========================================

module.exports = {
  FIELDS,
  REQUIRED_FIELDS,
  parseCsv,
  suggestMapping,
  validateMapping,
  parseDate,
  parseAmount,
  buildResults,
  markDuplicates,
  summarize,
  toClientRows,
  applyBalances,
  TEMPLATE_CSV,
};
