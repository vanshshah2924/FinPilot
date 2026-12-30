"use strict";

// services/bankMetadataParser.js

// ============================================
// CONFIGURATION
// ============================================

const MAX_METADATA_LENGTH = 200000;
const MAX_FIELD_LENGTH = 250;

// ============================================
// SUPPORTED INDIAN BANKS
// ============================================

const BANKS = [
  ["State Bank of India", "SBIN", /\b(?:state\s+bank\s+of\s+india|sbi)\b/i],
  ["HDFC Bank", "HDFC", /\bhdfc(?:\s+bank)?\b/i],
  ["ICICI Bank", "ICIC", /\bicici(?:\s+bank)?\b/i],
  ["Axis Bank", "UTIB", /\baxis\s+bank\b/i],
  ["Bank of Baroda", "BARB", /\b(?:bank\s+of\s+baroda|bob)\b/i],
  ["Punjab National Bank", "PUNB", /\b(?:punjab\s+national\s+bank|pnb)\b/i],
  ["Kotak Mahindra Bank", "KKBK", /\bkotak(?:\s+mahindra)?(?:\s+bank)?\b/i],
  ["Union Bank of India", "UBIN", /\bunion\s+bank\s+of\s+india\b/i],
  ["Canara Bank", "CNRB", /\bcanara\s+bank\b/i],
  ["Central Bank of India", "CBIN", /\bcentral\s+bank\s+of\s+india\b/i],
  ["Bank of India", "BKID", /\b(?:bank\s+of\s+india|boi)\b/i],
  ["Indian Overseas Bank", "IOBA", /\bindian\s+overseas\s+bank\b/i],
  ["Indian Bank", "IDIB", /\bindian\s+bank\b/i],
  ["IDBI Bank", "IBKL", /\bidbi(?:\s+bank)?\b/i],
  ["IDFC FIRST Bank", "IDFB", /\bidfc(?:\s+first)?(?:\s+bank)?\b/i],
  ["YES Bank", "YESB", /\byes\s+bank\b/i],
  ["Federal Bank", "FDRL", /\bfederal\s+bank\b/i],
  ["IndusInd Bank", "INDB", /\bindusind(?:\s+bank)?\b/i],
  ["AU Small Finance Bank", "AUBL", /\bau\s+small\s+finance\s+bank\b/i],
  ["Bandhan Bank", "BDBL", /\bbandhan\s+bank\b/i],
  ["UCO Bank", "UCBA", /\buco\s+bank\b/i],
  ["Bank of Maharashtra", "MAHB", /\bbank\s+of\s+maharashtra\b/i],
  ["South Indian Bank", "SIBL", /\bsouth\s+indian\s+bank\b/i],
  ["RBL Bank", "RATN", /\brbl\s+bank\b/i],
  ["Karur Vysya Bank", "KVBL", /\bkarur\s+vysya\s+bank\b/i],
  ["City Union Bank", "CIUB", /\bcity\s+union\s+bank\b/i],
  ["Jammu and Kashmir Bank", "JAKA", /\b(?:jammu\s+and\s+kashmir|j\s*&\s*k)\s+bank\b/i],
  ["Equitas Small Finance Bank", "ESFB", /\bequitas\b/i],
  ["Ujjivan Small Finance Bank", "UJVN", /\bujjivan\b/i],
  ["Saraswat Bank", "SRCB", /\bsaraswat\b/i],
  ["Standard Chartered Bank", "SCBL", /\bstandard\s+chartered\b/i],
  ["HSBC Bank", "HSBC", /\bhsbc\b/i],
  ["DBS Bank", "DBSS", /\bdbs\s+bank\b/i],
  ["Dhanlaxmi Bank", "DLXB", /\bdhanlaxmi\s+bank\b/i],
  ["Karnataka Bank", "KARB", /\bkarnataka\s+bank\b/i],
  ["Tamilnad Mercantile Bank", "TMBL", /\btamilnad\s+mercantile\s+bank\b/i],
  ["CSB Bank", "CSBK", /\b(?:csb\s+bank|catholic\s+syrian\s+bank)\b/i],
  ["DCB Bank", "DCBL", /\bdcb\s+bank\b/i],
  ["Suryoday Small Finance Bank", "SURY", /\bsuryoday\b/i],
  ["Jana Small Finance Bank", "JSFB", /\bjana\s+small\s+finance\s+bank\b/i],
  ["Utkarsh Small Finance Bank", "UTKS", /\butkarsh\s+small\s+finance\s+bank\b/i],
  ["Unity Small Finance Bank", "UNBA", /\bunity\s+small\s+finance\s+bank\b/i],
  ["India Post Payments Bank", "IPOS", /\b(?:india\s+post\s+payments\s+bank|ippb)\b/i],
  ["Airtel Payments Bank", "AIRP", /\bairtel\s+payments\s+bank\b/i],
  ["Fino Payments Bank", "FINO", /\bfino\s+payments\s+bank\b/i],
  ["Paytm Payments Bank", "PYTM", /\bpaytm\s+payments\s+bank\b/i],
  ["The Kalupur Commercial Co-operative Bank", "KCCB", /\bkalupur\b/i],
  ["The Ahmedabad Mercantile Co-operative Bank", "AMCB", /\bahmedabad\s+mercantile\b/i],
  ["The Gujarat State Co-operative Bank", "GSCB", /\bgujarat\s+state\s+co.?operative\s+bank\b/i],
];

// ============================================
// FIELD LABELS
// ============================================

const LABELS = {
  bank_name: String.raw`(?:bank[ \t]*name|name[ \t]*of[ \t]*bank|issuing[ \t]*bank)`,

  account_holder_name: String.raw`(?:account[ \t]*holder(?:['’]s)?(?:[ \t]*name)?|a[ \t]*\/[ \t]*c[ \t]*holder(?:[ \t]*name)?|customer[ \t]*name|account[ \t]*name|name[ \t]*of[ \t]*account[ \t]*holder|name[ \t]*of[ \t]*customer|customer[ \t]*full[ \t]*name|primary[ \t]*account[ \t]*holder|depositor[ \t]*name|account[ \t]*title|a\/c[ \t]*name|name[ \t]*of[ \t]*account)`,

  account_number: String.raw`(?:account[ \t]*(?:number|no\.?|num\.?|#)|a[ \t]*\/?[ \t]*c[ \t]*(?:number|no\.?|num\.?|#)|acct\.?[ \t]*(?:number|no\.?)|account[ \t]*id|savings[ \t]*account[ \t]*(?:number|no\.?)|account[ \t]*reference[ \t]*number)`,

  branch_name: String.raw`(?:branch[ \t]*name|home[ \t]*branch|account[ \t]*branch|base[ \t]*branch|servicing[ \t]*branch|sol[ \t]*branch|branch[ \t]*office|name[ \t]*of[ \t]*branch|branch(?![ \t]*(?:code|id|address|phone|contact|manager)))`,

  ifsc_code: String.raw`(?:ifsc(?:[ \t]*code)?|ifs[ \t]*code|i\.f\.s\.c\.?|neft[ \t]*ifsc|rtgs[ \t]*ifsc|branch[ \t]*ifsc)`,

  micr_code: String.raw`(?:micr(?:[ \t]*code|[ \t]*number|[ \t]*no\.?)?|m\.i\.c\.r\.?)`,

  bank_account_type: String.raw`(?:account[ \t]*type|a[ \t]*\/?[ \t]*c[ \t]*type|product[ \t]*type|account[ \t]*category|account[ \t]*scheme|scheme[ \t]*name|scheme[ \t]*description|scheme[ \t]*code|scheme|product[ \t]*name)`,

  opening_balance: String.raw`(?:opening[ \t]*bal(?:ance)?\.?|beginning[ \t]*balance|balance[ \t]*brought[ \t]*forward|balance[ \t]*b\/f|previous[ \t]*balance|starting[ \t]*balance|initial[ \t]*balance|brought[ \t]*forward[ \t]*balance|opening[ \t]*amount|opening[ \t]*ledger[ \t]*balance|opening[ \t]*book[ \t]*balance|balance[ \t]*at[ \t]*start|brought[ \t]*forward|balance[ \t]*brought[ \t]*fwd)`,

  closing_balance: String.raw`(?:closing[ \t]*bal(?:ance)?\.?|ending[ \t]*balance|balance[ \t]*carried[ \t]*forward|balance[ \t]*c\/f|final[ \t]*balance|carried[ \t]*forward[ \t]*balance|closing[ \t]*amount|closing[ \t]*ledger[ \t]*balance|closing[ \t]*book[ \t]*balance|balance[ \t]*at[ \t]*end|carried[ \t]*forward|balance[ \t]*carried[ \t]*fwd)`,

  statement_period: String.raw`(?:statement[ \t]*period|statement[ \t]*duration|period[ \t]*of[ \t]*statement|statement[ \t]*date[ \t]*range|transaction[ \t]*period|statement[ \t]*of[ \t]*account[ \t]*(?:for[ \t]*the[ \t]*period)?|account[ \t]*statement[ \t]*period|statement[ \t]*for[ \t]*the[ \t]*period|statement[ \t]*for[ \t]*period|period)`,

  statement_from: String.raw`(?:from[ \t]*date|statement[ \t]*from|period[ \t]*from|start[ \t]*date|statement[ \t]*start[ \t]*date|statement[ \t]*from[ \t]*date|date[ \t]*from)`,

  statement_to: String.raw`(?:to[ \t]*date|statement[ \t]*to|period[ \t]*to|end[ \t]*date|statement[ \t]*end[ \t]*date|statement[ \t]*to[ \t]*date|date[ \t]*to)`,

  currency: String.raw`(?:account[ \t]*currency|currency[ \t]*code|currency|ccy)`,
};

// ============================================
// STOP LABELS
// ============================================

const STOP_LABELS = [
  String.raw`customer[ \t]*id`,
  String.raw`cust\.?[ \t]*id`,
  String.raw`cif(?:[ \t]*(?:id|number|no\.?))?`,
  String.raw`branch[ \t]*(?:code|id|address|phone)`,
  String.raw`mobile(?:[ \t]*(?:number|no\.?))?`,
  String.raw`phone(?:[ \t]*(?:number|no\.?))?`,
  String.raw`email(?:[ \t]*id)?`,
  String.raw`address`,
  String.raw`pan(?:[ \t]*(?:number|no\.?))?`,
  String.raw`nominee`,
  String.raw`nomination`,
  String.raw`account[ \t]*status`,
  String.raw`account[ \t]*opening[ \t]*date`,
  String.raw`statement[ \t]*generated[ \t]*on`,
  String.raw`statement[ \t]*date`,
  String.raw`generated[ \t]*on`,
  String.raw`total[ \t]*debits?`,
  String.raw`total[ \t]*credits?`,
  String.raw`total[ \t]*withdrawals?`,
  String.raw`total[ \t]*deposits?`,
  String.raw`available[ \t]*balance`,
  String.raw`ledger[ \t]*balance`,
  String.raw`book[ \t]*balance`,
  String.raw`customer[ \t]*address`,
  String.raw`joint[ \t]*holder`,
  String.raw`sol[ \t]*id`,
];

const ALL_LABELS = [
  ...Object.values(LABELS),
  ...STOP_LABELS,
].join("|");

// ============================================
// TEXT NORMALIZATION
// ============================================

function normalizeText(input) {
  let text;

  if (Array.isArray(input)) {
    text = input
      .map((row) =>
        Array.isArray(row)
          ? row.map((cell) => String(cell ?? "")).join("\t")
          : String(row ?? "")
      )
      .join("\n");
  } else {
    text = String(input ?? "");
  }

  return text
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[：﹕]/g, ":")
    .replace(/[–—−]/g, "-")
    .replace(/[●▪■]/g, "•")
    .slice(0, MAX_METADATA_LENGTH);
}

function cleanValue(value, maxLength = MAX_FIELD_LENGTH) {
  return String(value ?? "")
    .replace(/^[\s:;,=|"']+/, "")
    .replace(/[\s:;,=|"']+$/, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function isEmptyValue(value) {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    /^(?:n\/a|na|null|undefined|not available|not applicable|nil|-)$/i.test(
      String(value).trim()
    )
  );
}

// ============================================
// TRANSACTION ROW PROTECTION
// ============================================

function isTransactionLine(line) {
  return /^\s*(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[- ]\d{2,4})(?:\s|$)/i.test(
    line
  );
}

function isTransactionHeader(line) {
  return (
    /\b(?:date|txn date|transaction date|value date)\b/i.test(line) &&
    /\b(?:remarks|narration|description|particulars|details)\b/i.test(line) &&
    /\b(?:debit|credit|withdrawal|deposit|amount)\b/i.test(line)
  );
}

function prepareMetadataText(input) {
  // Keep line boundaries intact.
  // Removing lines can incorrectly join a label
  // with an unrelated value from another line.

  return normalizeText(input)
    .split("\n")
    .map((line) => {
      if (isTransactionHeader(line)) {
        return "";
      }

      if (
        /^\s*page\s+\d+(?:\s+of\s+\d+)?\s*$/i.test(line)
      ) {
        return "";
      }

      return line;
    })
    .join("\n");
}

// ============================================
// LABEL-BASED EXTRACTION
// ============================================

function startsWithKnownLabel(value) {
  return new RegExp(
    `^[ \\t]*(?:${ALL_LABELS})(?=[ \\t:;,=|]|$)`,
    "i"
  ).test(value);
}

function removeFollowingLabels(value) {
  const pattern = new RegExp(
    `(?:[ \\t]+|[;,|])(?:${ALL_LABELS})(?=[ \\t]*[:=]|\\t| {2,}|$)`,
    "i"
  );

  return value.split(pattern)[0];
}

function extractFieldValues(
  text,
  label,
  maxLength = MAX_FIELD_LENGTH
) {
  const lines = String(text || "").split("\n");
  const values = [];

  const labelPattern = new RegExp(
    `(?:^|[ \\t;,|])(?:${label})(?=[ \\t:;,=|]|$)`,
    "gi"
  );

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];

    if (
      !line.trim() ||
      isTransactionHeader(line) ||
      isTransactionLine(line)
    ) {
      continue;
    }

    labelPattern.lastIndex = 0;

    let match;

    while ((match = labelPattern.exec(line))) {
      let value = line.slice(
        match.index + match[0].length
      );

      value = value.replace(/^[ \t:;,=|]+/, "");

      // Support a value immediately below its label.
      if (!value.trim()) {
        const nextLine =
          lines[index + 1]?.trim() || "";

        const isDateOnly = Boolean(
          normalizeDate(nextLine)
        );

        if (
          nextLine &&
          !startsWithKnownLabel(nextLine) &&
          !isTransactionHeader(nextLine) &&
          (
            !isTransactionLine(nextLine) ||
            isDateOnly
          )
        ) {
          value = nextLine;
        }
      }

      if (
        !value.trim() ||
        startsWithKnownLabel(value)
      ) {
        continue;
      }

      value = removeFollowingLabels(value);
      value = cleanValue(value, maxLength);

      if (!isEmptyValue(value)) {
        values.push(value);
      }
    }
  }

  return [...new Set(values)];
}

function extractField(
  text,
  label,
  maxLength = MAX_FIELD_LENGTH
) {
  return (
    extractFieldValues(
      text,
      label,
      maxLength
    )[0] || null
  );
}

// ============================================
// IFSC DETECTION
// ============================================

function extractIFSC(text) {
  const values = extractFieldValues(
    text,
    LABELS.ifsc_code,
    100
  );

  const codes = new Set();

  for (const value of values) {
    const normalized = value
      .toUpperCase()
      .replace(/[ \t-]/g, "");

    if (/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalized)) {
      codes.add(normalized);
      continue;
    }

    const matches =
      value
        .toUpperCase()
        .match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g) || [];

    for (const code of matches) {
      codes.add(code);
    }
  }

  // An explicitly labelled IFSC is preferred.

  if (codes.size === 1) {
    return [...codes][0];
  }

  // Do not guess between different labelled codes.

  if (codes.size > 1) {
    return null;
  }

  // Fallback for statements without an IFSC label.
  // Search only the supplied metadata region.

  const safeText = text
    .split("\n")
    .filter((line) => !isTransactionLine(line))
    .join("\n");

  const matches =
    safeText
      .toUpperCase()
      .match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g) || [];

  const recognized = [
    ...new Set(
      matches.filter((code) =>
        BANKS.some(
          (bank) =>
            bank[1] === code.slice(0, 4)
        )
      )
    ),
  ];

  return recognized.length === 1
    ? recognized[0]
    : null;
}

// ============================================
// MICR DETECTION
// ============================================

function extractMICR(text) {
  const values = extractFieldValues(
    text,
    LABELS.micr_code,
    60
  );

  const codes = new Set();

  for (const value of values) {
    const normalized = value.replace(
      /[ \t-]/g,
      ""
    );

    if (/^\d{9}$/.test(normalized)) {
      codes.add(normalized);
      continue;
    }

    const matches =
      value.match(/\b\d{9}\b/g) || [];

    for (const code of matches) {
      codes.add(code);
    }
  }

  return codes.size === 1
    ? [...codes][0]
    : null;
}

// ============================================
// BANK NAME DETECTION
// ============================================

function findBanksByName(value) {
  const matches = BANKS
    .filter((bank) => bank[2].test(value || ""))
    .sort((a, b) => b[0].length - a[0].length);

  // Prevent "Bank of India" from incorrectly
  // matching inside "State Bank of India".

  return matches.filter(
    (bank, index) =>
      !matches
        .slice(0, index)
        .some((longer) =>
          longer[0]
            .toLowerCase()
            .includes(bank[0].toLowerCase())
        )
  );
}

function getBankByIFSC(ifscCode) {
  if (
    !ifscCode ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)
  ) {
    return null;
  }

  return (
    BANKS.find(
      (bank) => bank[1] === ifscCode.slice(0, 4)
    ) || null
  );
}

function detectBank(text, ifscCode) {
  const byIFSC = getBankByIFSC(ifscCode);

  const labeledValues = extractFieldValues(
    text,
    LABELS.bank_name,
    150
  );

  const explicitBanks = new Set();

  for (const value of labeledValues) {
    const candidates = findBanksByName(value);

    if (candidates.length === 1) {
      explicitBanks.add(candidates[0][0]);
    } else if (candidates.length > 1) {
      for (const candidate of candidates) {
        explicitBanks.add(candidate[0]);
      }
    } else if (/\bbank\b/i.test(value)) {
      explicitBanks.add(value);
    }
  }

  // PRIORITY 1:
  // Recognized IFSC code.
  //
  // Incidental bank names in headers must not
  // override a recognized account IFSC.
  //
  // A genuinely conflicting explicit Bank Name
  // field still requires manual review.

  if (byIFSC) {
    if (
      explicitBanks.size > 0 &&
      (
        explicitBanks.size !== 1 ||
        !explicitBanks.has(byIFSC[0])
      )
    ) {
      return null;
    }

    return byIFSC[0];
  }

  // PRIORITY 2:
  // Explicitly labelled bank name.

  if (explicitBanks.size === 1) {
    return [...explicitBanks][0];
  }

  if (explicitBanks.size > 1) {
    return null;
  }

  // PRIORITY 3:
  // Bank name in document heading.

  const headerLines = text
    .split("\n")
    .filter(
      (line) =>
        line.trim() &&
        !isTransactionLine(line) &&
        !isTransactionHeader(line)
    )
    .slice(0, 60);

  const headingBanks = new Set();

  for (const line of headerLines.slice(0, 12)) {
    const candidates = findBanksByName(line);

    if (candidates.length === 1) {
      headingBanks.add(candidates[0][0]);
    }
  }

  if (headingBanks.size === 1) {
    return [...headingBanks][0];
  }

  if (headingBanks.size > 1) {
    return null;
  }

  // PRIORITY 4:
  // Recognized bank name in metadata.

  const candidates = findBanksByName(
    headerLines.join("\n")
  );

  if (candidates.length === 1) {
    return candidates[0][0];
  }

  if (candidates.length > 1) {
    return null;
  }

  // PRIORITY 5:
  // Unlisted regional/co-operative bank headings.

  const regionalBanks = headerLines
    .map((line) => cleanValue(line, 150))
    .filter((line) =>
      /^(?:the\s+)?[a-z][a-z .&'()-]{2,100}\s+bank(?:\s+(?:ltd\.?|limited))?$/i.test(
        line
      )
    )
    .filter(
      (line) =>
        !/\b(?:account|statement|transfer|beneficiary|payment|welcome|your)\b/i.test(
          line
        )
    );

  const unique = [...new Set(regionalBanks)];

  return unique.length === 1
    ? unique[0]
    : null;
}

// ============================================
// ACCOUNT NUMBER NORMALIZATION
// ============================================

function normalizeAccountNumber(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const normalized = String(value)
    .normalize("NFKC")
    .replace(/[\s-]/g, "")
    .replace(/[●▪■]/g, "•")
    .toUpperCase();

  if (!/^[0-9X*•]{6,30}$/.test(normalized)) {
    return null;
  }

  if (!/\d/.test(normalized)) {
    return null;
  }

  return normalized;
}

function isMaskedAccountNumber(number) {
  return Boolean(
    number &&
    /[X*•]/i.test(String(number))
  );
}

function extractAccountNumber(text) {
  const values = extractFieldValues(
    text,
    LABELS.account_number,
    150
  );

  const fullNumbers = new Set();
  const maskedNumbers = new Set();

  for (const value of values) {
    let number = normalizeAccountNumber(value);

    if (!number) {
      const match = value.match(
        /^([0-9Xx*•]+(?:[ \t-]+[0-9Xx*•]+)*)(?=$|[ \t]*[,(]|[ \t]+[A-Za-z])/
      );

      if (match) {
        number = normalizeAccountNumber(
          match[1]
        );
      }
    }

    if (!number) {
      continue;
    }

    if (isMaskedAccountNumber(number)) {
      maskedNumbers.add(number);
    } else {
      fullNumbers.add(number);
    }
  }

  // Multiple full account numbers are ambiguous.

  if (fullNumbers.size > 1) {
    return null;
  }

  if (fullNumbers.size === 1) {
    const full = [...fullNumbers][0];

    for (const masked of maskedNumbers) {
      const suffix =
        masked.match(/\d+$/)?.[0];

      if (
        suffix &&
        !full.endsWith(suffix)
      ) {
        return null;
      }
    }

    return full;
  }

  if (maskedNumbers.size === 1) {
    return [...maskedNumbers][0];
  }

  if (maskedNumbers.size > 1) {
    const suffixes = [
      ...maskedNumbers,
    ].map(
      (number) =>
        number.match(/\d{4}$/)?.[0] || null
    );

    if (
      suffixes.every(Boolean) &&
      new Set(suffixes).size === 1
    ) {
      return "XXXX" + suffixes[0];
    }
  }

  return null;
}

function maskAccountNumber(number) {
  if (!number) {
    return null;
  }

  const suffix = String(number)
    .match(/\d{1,4}$/)?.[0];

  return suffix
    ? "XXXX" + suffix
    : null;
}

// ============================================
// ACCOUNT HOLDER DETECTION
// ============================================

function normalizeHolderName(value) {
  if (!value) {
    return null;
  }

  const name = cleanValue(value, 150)
    .replace(
      /^(?:mr|mrs|ms|miss|shri|sri|smt|dr|m\/s)\.?\s+/i,
      ""
    )
    .trim();

  if (
    name.length < 2 ||
    !/\p{L}/u.test(name) ||
    /\d/.test(name) ||
    isEmptyValue(name)
  ) {
    return null;
  }

  if (
    !/^[\p{L}\p{M}\s.'’&(),-]+$/u.test(name)
  ) {
    return null;
  }

  if (
    /\b(?:statement|account number|ifsc|micr|customer id)\b/i.test(
      name
    )
  ) {
    return null;
  }

  return name;
}

function extractAccountHolder(text) {
  const values = extractFieldValues(
    text,
    LABELS.account_holder_name,
    150
  );

  const names = values
    .map(normalizeHolderName)
    .filter(Boolean);

  const uniqueNames = new Map();

  for (const name of names) {
    uniqueNames.set(
      name.toLowerCase(),
      name
    );
  }

  if (uniqueNames.size === 1) {
    return [...uniqueNames.values()][0];
  }

  if (uniqueNames.size > 1) {
    return null;
  }

  // Generic Name: fallback.
  // Anchored to the beginning of the line so that
  // Branch Name or Bank Name is not used.

  const genericNames = text
    .split("\n")
    .map((line) =>
      line.match(/^\s*name\s*[:=]\s*(.+)$/i)
    )
    .filter(Boolean)
    .map((match) =>
      normalizeHolderName(
        removeFollowingLabels(match[1])
      )
    )
    .filter(Boolean);

  const unique = new Map();

  for (const name of genericNames) {
    unique.set(name.toLowerCase(), name);
  }

  return unique.size === 1
    ? [...unique.values()][0]
    : null;
}

// ============================================
// BRANCH DETECTION
// ============================================

function extractBranchName(text) {
  const values = extractFieldValues(
    text,
    LABELS.branch_name,
    150
  );

  const branches = values
    .map((value) => cleanValue(value, 150))
    .filter((value) => {
      if (
        isEmptyValue(value) ||
        !/\p{L}/u.test(value)
      ) {
        return false;
      }

      if (
        /^\d+$/.test(value) ||
        /^[A-Z]{4}0[A-Z0-9]{6}$/i.test(value)
      ) {
        return false;
      }

      return true;
    });

  const unique = new Map();

  for (const branch of branches) {
    unique.set(
      branch.toLowerCase(),
      branch
    );
  }

  return unique.size === 1
    ? [...unique.values()][0]
    : null;
}

// ============================================
// ACCOUNT TYPE DETECTION
// ============================================

function classifyAccountType(value) {
  if (!value) {
    return null;
  }

  if (/\bsalary\b/i.test(value)) {
    return "salary";
  }

  if (
    /\bsav(?:ing|ings)?\b|\bsb\b|\bsbgen\b|\bsbreg\b|\bsbacc\b/i.test(
      value
    )
  ) {
    return "savings";
  }

  if (
    /\bcurrent\b|\bca\b|\bcagen\b|\bcaacc\b/i.test(
      value
    )
  ) {
    return "current";
  }

  if (/\bcredit\s*card\b/i.test(value)) {
    return "credit_card";
  }

  if (
    /\bloan\b|\boverdraft\b|\bcash\s+credit\b/i.test(
      value
    )
  ) {
    return "loan";
  }

  if (
    /\bfixed\s+deposit\b|\brecurring\s+deposit\b|\bwallet\b/i.test(
      value
    )
  ) {
    return "other";
  }

  return null;
}

function extractAccountType(text) {
  const values = extractFieldValues(
    text,
    LABELS.bank_account_type,
    150
  );

  const types = [
    ...new Set(
      values
        .map(classifyAccountType)
        .filter(Boolean)
    ),
  ];

  if (types.length === 1) {
    return types[0];
  }

  if (
    types.length === 2 &&
    types.includes("salary") &&
    types.includes("savings")
  ) {
    return "salary";
  }

  if (types.length > 1) {
    return null;
  }

  const header = text
    .split("\n")
    .filter((line) => !isTransactionLine(line))
    .slice(0, 60)
    .join("\n");

  if (/\bsalary\s+(?:bank\s+)?account\b/i.test(header)) {
    return "salary";
  }

  if (/\bsavings?\s+(?:bank\s+)?account\b/i.test(header)) {
    return "savings";
  }

  if (/\bcurrent\s+account\b/i.test(header)) {
    return "current";
  }

  return null;
}

// ============================================
// BALANCE NORMALIZATION
// ============================================

function parseBalance(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  let text = String(value)
    .normalize("NFKC")
    .replace(/[−–—]/g, "-")
    .trim();

  if (!text) {
    return null;
  }

  // Remove recognized currency indicators.

  text = text
    .replace(
      /₹|\b(?:INR|USD|EUR|GBP|AED|CAD|AUD|SGD|JPY|CHF|HKD|NZD|SAR|QAR|OMR|KWD|BHD)\b|\bRs\.?/gi,
      ""
    )
    .trim();

  const debit =
    /(?:DR|DEBIT|D)\s*$/i.test(text) ||
    /^\s*(?:DR|DEBIT)\b/i.test(text);

  const credit =
    /(?:CR|CREDIT|C)\s*$/i.test(text) ||
    /^\s*(?:CR|CREDIT)\b/i.test(text);

  if (debit && credit) {
    return null;
  }

  text = text
    .replace(/^(?:DR|CR|DEBIT|CREDIT)\s*/i, "")
    .replace(/(?:DR|CR|DEBIT|CREDIT|D|C)\s*$/i, "")
    .trim();

  const negative =
    /^\s*-/.test(text) ||
    /-\s*$/.test(text) ||
    /^\s*\(.*\)\s*$/.test(text) ||
    debit;

  if (credit && negative) {
    return null;
  }

  // Support accounting parentheses.

  if (/^\(.*\)$/.test(text)) {
    text = text.slice(1, -1).trim();
  }

  text = text
    .replace(/-$/, "")
    .trim();

  // Reject multiple separate numeric values.

  if (/\d\s+\d/.test(text)) {
    return null;
  }

  text = text.replace(/\s/g, "");

  // Validate Indian and international grouping.

  if (text.includes(",")) {
    const validGrouping =
      /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text) ||
      /^[+-]?\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d{1,2})?$/.test(text);

    if (!validGrouping) {
      return null;
    }
  }

  text = text.replace(/,/g, "");

  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const amount = Number(text);

  if (
    !Number.isFinite(amount) ||
    !Number.isSafeInteger(
      Math.round(amount * 100)
    )
  ) {
    return null;
  }

  if (amount === 0) {
    return 0;
  }

  return negative
    ? -Math.abs(amount)
    : amount;
}

// ============================================
// DATE NORMALIZATION
// ============================================

const MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_PATTERN =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|" +
  "Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|" +
  "Aug(?:ust)?|Sep(?:t(?:ember)?)?|" +
  "Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

function normalizeYear(year) {
  const value = Number(year);

  if (!Number.isInteger(value)) {
    return null;
  }

  if (String(year).length === 2) {
    return value >= 70
      ? 1900 + value
      : 2000 + value;
  }

  return value;
}

function normalizeDate(value) {
  if (!value) {
    return null;
  }

  const text = String(value)
    .normalize("NFKC")
    .trim()
    .replace(/(\d)(?:st|nd|rd|th)\b/gi, "$1");

  let year;
  let month;
  let day;

  let match = text.match(
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/
  );

  if (match) {
    [, year, month, day] = match;
  } else {
    match = text.match(
      /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/
    );

    if (match) {
      // Indian bank statements default to DMY.

      [, day, month, year] = match;
    } else {
      const dayFirst = new RegExp(
        `^(\\d{1,2})[\\s/.-]+(${MONTH_PATTERN})[\\s,/.-]+(\\d{2}|\\d{4})$`,
        "i"
      );

      match = text.match(dayFirst);

      if (match) {
        day = match[1];

        month = MONTHS[
          match[2].slice(0, 3).toLowerCase()
        ];

        year = match[3];
      } else {
        const monthFirst = new RegExp(
          `^(${MONTH_PATTERN})[\\s/.-]+(\\d{1,2})[\\s,/.-]+(\\d{2}|\\d{4})$`,
          "i"
        );

        match = text.match(monthFirst);

        if (!match) {
          return null;
        }

        month = MONTHS[
          match[1].slice(0, 3).toLowerCase()
        ];

        day = match[2];
        year = match[3];
      }
    }
  }

  year = normalizeYear(year);
  month = Number(month);
  day = Number(day);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

// ============================================
// DATE EXTRACTION
// ============================================

const DATE_PATTERN =
  String.raw`(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}` +
  String.raw`|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2})` +
  String.raw`|\d{1,2}[\s/.-]+` +
  MONTH_PATTERN +
  String.raw`[\s,/.-]+(?:\d{4}|\d{2})` +
  "|" +
  MONTH_PATTERN +
  String.raw`[\s/.-]+\d{1,2}[\s,/.-]+(?:\d{4}|\d{2}))`;

function extractDates(value) {
  if (!value) {
    return [];
  }

  const pattern = new RegExp(
    `\\b${DATE_PATTERN}\\b`,
    "gi"
  );

  const matches =
    String(value).match(pattern) || [];

  return matches
    .map(normalizeDate)
    .filter(Boolean);
}

// ============================================
// STATEMENT PERIOD DETECTION
// ============================================


function extractStatementPeriod(text) {
  const source = normalizeText(text);

  const starts = new Set();
  const ends = new Set();

  function addRange(rawStart, rawEnd) {
    const start = normalizeDate(rawStart);
    const end = normalizeDate(rawEnd);

    if (!start || !end || start > end) {
      return;
    }

    starts.add(start);
    ends.add(end);
  }

  // Normalize PDF whitespace for period extraction only.
  // Preserve the original text for other metadata fields.
  const compact = source
    .replace(/\s+/g, " ")
    .trim();

  // Supports:
  // Statement Period From: 07-09-2026 To: 07-12-2026
  // Statement Period: 07-09-2026 to 07-12-2026
  // Statement Period: 07-09-2026 - 07-12-2026
  // Multiline PDF statement periods.

  const periodLabel =
    "(?:statement\\s+period|" +
    "statement\\s+duration|" +
    "period\\s+of\\s+statement|" +
    "statement\\s+date\\s+range|" +
    "transaction\\s+period|" +
    "account\\s+statement|" +
    "statement\\s+of\\s+account|" +
    "statement\\s+for\\s+(?:the\\s+)?period|" +
    "date\\s+range|" +
    "period)";

  const periodPattern = new RegExp(
    "\\b" +
      periodLabel +
      "\\b\\s*[:=]?\\s*" +
      "(?:from(?:\\s+date)?\\s*[:=]?\\s*)?" +
      "(" + DATE_PATTERN + ")" +
      "\\s*" +
      "(?:to(?:\\s+date)?|till|through|until|upto|up\\s+to|-)" +
      "\\s*[:=]?\\s*" +
      "(" + DATE_PATTERN + ")" +
      "(?!\\d)",
    "gi"
  );

  let match;

  while ((match = periodPattern.exec(compact))) {
    addRange(match[1], match[2]);
  }

  // Detect separately labelled statement dates.

  const fromValues = extractFieldValues(
    source,
    LABELS.statement_from
  );

  const toValues = extractFieldValues(
    source,
    LABELS.statement_to
  );

  for (const value of fromValues) {
    const dates = extractDates(value);

    if (dates.length === 1) {
      starts.add(dates[0]);
    }
  }

  for (const value of toValues) {
    const dates = extractDates(value);

    if (dates.length === 1) {
      ends.add(dates[0]);
    }
  }

  // Support explicitly labelled dates separated
  // by PDF line breaks.

  const separateFromPattern = new RegExp(
    "\\b(?:statement\\s+from(?:\\s+date)?|" +
      "from\\s+date|" +
      "period\\s+from|" +
      "statement\\s+start\\s+date|" +
      "start\\s+date|" +
      "date\\s+from)" +
      "\\s*[:=]?\\s*" +
      "(" + DATE_PATTERN + ")" +
      "(?!\\d)",
    "gi"
  );

  const separateToPattern = new RegExp(
    "\\b(?:statement\\s+to(?:\\s+date)?|" +
      "to\\s+date|" +
      "period\\s+to|" +
      "statement\\s+end\\s+date|" +
      "end\\s+date|" +
      "date\\s+to)" +
      "\\s*[:=]?\\s*" +
      "(" + DATE_PATTERN + ")" +
      "(?!\\d)",
    "gi"
  );

  while ((match = separateFromPattern.exec(compact))) {
    const date = normalizeDate(match[1]);

    if (date) {
      starts.add(date);
    }
  }

  while ((match = separateToPattern.exec(compact))) {
    const date = normalizeDate(match[1]);

    if (date) {
      ends.add(date);
    }
  }

  // Support a From / To pair inside a bounded
  // statement-period metadata region.

  const lines = source.split("\n");

  for (let i = 0; i < lines.length; i++) {
    if (
      !/\b(?:statement\s*period|statement\s*duration|date\s*range|period\s*of\s*statement)\b/i.test(
        lines[i]
      )
    ) {
      continue;
    }

    const region = [];

    for (
      let j = i;
      j < Math.min(i + 16, lines.length);
      j++
    ) {
      const line = lines[j];

      if (
        j > i &&
        (
          isTransactionHeader(line) ||
          isTransactionLine(line)
        )
      ) {
        break;
      }

      region.push(line);
    }

    const block = region
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    const fromToPattern = new RegExp(
      "\\bfrom(?:\\s+date)?\\s*[:=]?\\s*" +
        "(" + DATE_PATTERN + ")" +
        "\\s*" +
        "(?:to(?:\\s+date)?|till|through|until)" +
        "\\s*[:=]?\\s*" +
        "(" + DATE_PATTERN + ")" +
        "(?!\\d)",
      "i"
    );

    const range = block.match(fromToPattern);

    if (range) {
      addRange(range[1], range[2]);
    }
  }

  // Never guess when explicit dates conflict.

  let startDate =
    starts.size === 1
      ? [...starts][0]
      : null;

  let endDate =
    ends.size === 1
      ? [...ends][0]
      : null;

  if (
    starts.size > 1 ||
    ends.size > 1 ||
    (
      startDate &&
      endDate &&
      startDate > endDate
    )
  ) {
    startDate = null;
    endDate = null;
  }

  return {
    statement_from: startDate,

    statement_to: endDate,

    statement_period:
      startDate && endDate
        ? `${startDate} to ${endDate}`
        : null,
  };
}


// ============================================
// BALANCE EXTRACTION
// ============================================

function extractBalanceValues(text, label) {
  const values = extractFieldValues(
    text,
    label,
    150
  );

  const balances = new Set();

  for (const value of values) {
    let amount = parseBalance(value);

    if (amount === null) {
      // Support:
      // Opening Balance as on 01/11/2026: 1000
      // Closing Balance as of 30/11/2026: 5000

      const datedBalance = new RegExp(
        `^(?:as[ \\t]+(?:on|of)|on|at)[ \\t]*` +
          `${DATE_PATTERN}[ \\t:=-]+(.+)$`,
        "i"
      );

      const match = value.match(datedBalance);

      if (match) {
        amount = parseBalance(match[1]);
      }
    }

    if (amount !== null) {
      balances.add(amount);
    }
  }

  return balances;
}

function extractBalance(text, label) {
  const balances = extractBalanceValues(
    text,
    label
  );

  return balances.size === 1
    ? [...balances][0]
    : null;
}

function combineBalanceValues(
  headerText,
  footerText,
  label
) {
  const headerBalances =
    extractBalanceValues(
      headerText,
      label
    );

  const footerBalances =
    extractBalanceValues(
      footerText,
      label
    );

  const allBalances = new Set([
    ...headerBalances,
    ...footerBalances,
  ]);

  // Do not silently select one balance when
  // multiple explicitly extracted values disagree.

  return allBalances.size === 1
    ? [...allBalances][0]
    : null;
}

// ============================================
// CURRENCY DETECTION
// ============================================

function extractCurrency(text) {
  const values = extractFieldValues(
    text,
    LABELS.currency,
    100
  );

  const currencies = new Set();

  for (const value of values) {
    const codes =
      value
        .toUpperCase()
        .match(
          /\b(?:INR|USD|EUR|GBP|AED|CAD|AUD|SGD|JPY|CHF|HKD|NZD|SAR|QAR|OMR|KWD|BHD)\b/g
        ) || [];

    for (const code of codes) {
      currencies.add(code);
    }

    if (
      /\bindian\s+rupees?\b|\brupees?\b|₹/i.test(
        value
      )
    ) {
      currencies.add("INR");
    }
  }

  if (currencies.size === 1) {
    return [...currencies][0];
  }

  if (currencies.size > 1) {
    return null;
  }

  if (
    /₹|\bINR\b|\bRs\.|\bindian\s+rupees?\b/i.test(
      text
    )
  ) {
    return "INR";
  }

  // Never assume INR from bank location alone.

  return null;
}

// ============================================
// MISSING FIELD DETECTION
// ============================================

function getMissingFields(metadata) {
  const fields = [
    "bank_name",
    "account_holder_name",
    "account_number",
    "branch_name",
    "ifsc_code",
    "micr_code",
    "bank_account_type",
    "opening_balance",
    "closing_balance",
    "statement_from",
    "statement_to",
    "currency",
  ];

  return fields.filter((field) => {
    const value = metadata[field];

    // Zero is a valid balance.

    return (
      value === null ||
      value === undefined ||
      value === ""
    );
  });
}

// ============================================
// MAIN METADATA PARSER
// ============================================

function parseBankMetadata(
  input,
  options = {}
) {
  // IMPORTANT:
  // input must contain statement header/preamble
  // metadata only, not transaction descriptions.
  //
  // footerText must contain statement summary
  // metadata only.

  const text = prepareMetadataText(input);

  const footer = prepareMetadataText(
    options.footerText || ""
  );

  // Detect account IFSC.

  const ifscCode = extractIFSC(text);

  // Extract complete or masked account number.

  const accountNumber =
    extractAccountNumber(text);

  const accountNumberMasked =
    isMaskedAccountNumber(accountNumber);

  // Detect bank name using the improved
  // IFSC-first priority system.

  const bankName = detectBank(
    text,
    ifscCode
  );

  // Detect statement dates.

  const period = extractStatementPeriod(
  [text, footer].filter(Boolean).join("\n")
);

  // Detect opening and closing balances
  // from both metadata regions.

  const openingBalance =
    combineBalanceValues(
      text,
      footer,
      LABELS.opening_balance
    );

  const closingBalance =
    combineBalanceValues(
      text,
      footer,
      LABELS.closing_balance
    );

  const metadata = {
    bank_name: bankName,

    account_holder_name:
      extractAccountHolder(text),

    account_number:
      accountNumber,

    account_number_display:
      maskAccountNumber(accountNumber),

    account_number_masked:
      accountNumberMasked,

    branch_name:
      extractBranchName(text),

    ifsc_code:
      ifscCode,

    micr_code:
      extractMICR(text),

    bank_account_type:
      extractAccountType(text),

    opening_balance:
      openingBalance,

    closing_balance:
      closingBalance,

    statement_period:
      period.statement_period,

    statement_from:
      period.statement_from,

    statement_to:
      period.statement_to,

    currency:
      extractCurrency(text),
  };

  const missingFields =
    getMissingFields(metadata);

  // Automatic account creation must require
  // a bank name and a complete account number.
  //
  // Masked account numbers must not be treated
  // as unique account identities.

  const hasBankIdentity = Boolean(
    metadata.bank_name &&
    metadata.account_number &&
    !metadata.account_number_masked &&
    /^\d{6,30}$/.test(
      metadata.account_number
    )
  );

  return {
    ...metadata,

    missing_fields:
      missingFields,

    has_bank_identity:
      hasBankIdentity,
  };
}

// ============================================
// SAFE PUBLIC METADATA
// ============================================

function toPublicMetadata(metadata) {
  if (!metadata) {
    return null;
  }

  const maskedNumber =
    maskAccountNumber(
      metadata.account_number
    ) ||
    maskAccountNumber(
      metadata.account_number_display
    );

  return {
    bank_name:
      metadata.bank_name ?? null,

    account_holder_name:
      metadata.account_holder_name ?? null,

    account_number:
      maskedNumber,

    account_number_display:
      maskedNumber,

    // Describes whether the original statement
    // contained a masked account number.

    account_number_masked:
      Boolean(metadata.account_number_masked),

    branch_name:
      metadata.branch_name ?? null,

    ifsc_code:
      metadata.ifsc_code ?? null,

    micr_code:
      metadata.micr_code ?? null,

    bank_account_type:
      metadata.bank_account_type ?? null,

    opening_balance:
      metadata.opening_balance ?? null,

    closing_balance:
      metadata.closing_balance ?? null,

    statement_period:
      metadata.statement_period ?? null,

    statement_from:
      metadata.statement_from ?? null,

    statement_to:
      metadata.statement_to ?? null,

    currency:
      metadata.currency ?? null,

    missing_fields:
      Array.isArray(metadata.missing_fields)
        ? metadata.missing_fields
        : [],

    has_bank_identity:
      Boolean(metadata.has_bank_identity),
  };
}

// ============================================
// EXPORTS
// ============================================

module.exports = {
  parseBankMetadata,
  toPublicMetadata,
  maskAccountNumber,
  isMaskedAccountNumber,
  normalizeDate,
  parseBalance,
};