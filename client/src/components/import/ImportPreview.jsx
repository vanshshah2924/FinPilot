import { useMemo, useState } from "react";

import {
  X,
  ChevronLeft,
  ChevronRight,
  Landmark,
  CheckCircle2,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeft,
  ArrowLeftRight,
  Wallet,
  ListChecks,
  Loader2,
  ShieldCheck,
  FileCheck2,
} from "lucide-react";

// ==========================================
// CONFIGURATION
// ==========================================

const PAGE_SIZE = 25;

// ==========================================
// FORMATTING HELPERS
// ==========================================

function fmt(value, currency = "INR") {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "Not available";
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return `${currency} ${Number(value).toFixed(2)}`;
  }
}

function formatLabel(value) {
  if (!value) return "—";

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// ==========================================
// STATISTIC COMPONENT
// ==========================================

function StatCard({
  label,
  value,
  tone = "",
  Icon,
}) {
  return (
    <div className="im-card im-stat im-preview-stat">

      <div className="im-stat-heading">

        <span className="im-muted">
          {label}
        </span>

        {Icon && (
          <Icon
            size={18}
            className={tone}
          />
        )}

      </div>

      <strong className={tone}>
        {value}
      </strong>

    </div>
  );
}

// ==========================================
// RECONCILIATION ROW
// ==========================================

function BalanceRow({
  label,
  value,
  currency,
  tone = "",
}) {
  return (
    <div className="im-reconcile-row">

      <span className="im-muted">
        {label}
      </span>

      <strong className={tone}>
        {fmt(value, currency)}
      </strong>

    </div>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================


// FINPILOT RECIPIENT REVIEW DISPLAY

function buildReviewGroups(groups, rows) {
  if (
    !Array.isArray(groups) ||
    !Array.isArray(rows)
  ) {
    return [];
  }

  const rowMap = new Map();
  const repeatedRows = new Set();

  for (const row of rows) {
    if (rowMap.has(row.n)) {
      repeatedRows.add(row.n);
    }

    rowMap.set(row.n, row);
  }

  const usedRows = new Set();
  const usedGroups = new Set();
  const result = [];

  for (const group of groups) {
    if (
      !group ||
      typeof group.groupId !== "string" ||
      !group.groupId ||
      usedGroups.has(group.groupId) ||
      group.reviewOnly !== true ||
      group.autoLearningEligible !== false ||
      group.ownershipVerified !== false ||
      !["income", "expense"].includes(group.type) ||
      !["strong", "composite"].includes(group.strength) ||
      !Array.isArray(group.rowNumbers) ||
      group.count !== group.rowNumbers.length ||
      group.count < 2
    ) {
      continue;
    }

    const numbers = new Set(group.rowNumbers);

    if (numbers.size !== group.count) {
      continue;
    }

    const members = group.rowNumbers.map(
      number => rowMap.get(number)
    );

    const valid = members.every(row =>
      row &&
      Number.isSafeInteger(row.n) &&
      row.n > 0 &&
      !repeatedRows.has(row.n) &&
      !usedRows.has(row.n) &&
      row.status === "valid" &&
      !row.duplicateOf &&
      !row.isDuplicate &&
      !row.excluded &&
      row.data?.type === group.type
    );

    if (!valid) continue;

    usedGroups.add(group.groupId);

    for (const row of members) {
      usedRows.add(row.n);
    }

    result.push({
      groupId: group.groupId,
      type: group.type,
      strength: group.strength,
      rows: members,
    });
  }

  return result;
}


// FINPILOT INDIVIDUAL CATEGORY CORRECTION

const DEFAULT_ROW_CATEGORY = "__default__";
const EMPTY_ROW_CATEGORY = "__uncategorized__";

function isCategoryId(value) {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
}

function hasRowCategory(map, number) {
  return Object.prototype.hasOwnProperty.call(
    map,
    number
  );
}

function canCorrectRow(row, selected) {
  return Boolean(
    row &&
    Number.isSafeInteger(row.n) &&
    row.n > 0 &&
    row.status === "valid" &&
    !row.duplicateOf &&
    !row.isDuplicate &&
    !row.excluded &&
    row.selected !== false &&
    selected.has(row.n) &&
    ["income", "expense"].includes(row.data?.type)
  );
}

function getRowCategoryOptions(row, categories) {
  return categories.filter(category =>
    category &&
    category.type === row.data?.type &&
    category.is_active !== false &&
    isCategoryId(String(category._id || ""))
  );
}

function updateRowCategory(
  previous,
  row,
  value,
  categories,
  selected
) {
  if (!canCorrectRow(row, selected)) {
    return previous;
  }

  if (value === DEFAULT_ROW_CATEGORY) {
    const next = { ...previous };

    delete next[row.n];

    return next;
  }

  if (value === EMPTY_ROW_CATEGORY) {
    return {
      ...previous,
      [row.n]: null,
    };
  }

  const validCategory =
    getRowCategoryOptions(row, categories)
      .some(category =>
        String(category._id) === value
      );

  if (!validCategory) {
    return previous;
  }

  return {
    ...previous,
    [row.n]: value,
  };
}

function buildSelectedRowCategoryMap(
  map,
  rows,
  selected,
  categories
) {
  const result = {};

  const counts = new Map();

  for (const row of rows) {
    counts.set(
      row.n,
      (counts.get(row.n) || 0) + 1
    );
  }

  for (const row of rows) {
    if (
      counts.get(row.n) !== 1 ||
      !canCorrectRow(row, selected) ||
      !hasRowCategory(map, row.n)
    ) {
      continue;
    }

    const value = map[row.n];

    if (
      value === null ||
      getRowCategoryOptions(row, categories)
        .some(category =>
          String(category._id) === value
        )
    ) {
      result[row.n] = value;
    }
  }

  return result;
}


function RowCategoryEditor({
  row,
  selected,
  categories,
  rowCategoryMap,
  getCategoryName,
  onChange,
  confirming,
}) {
  const corrected = hasRowCategory(
    rowCategoryMap,
    row.n
  );

  const eligible = canCorrectRow(
    row,
    selected
  );

  if (!eligible) {
    return (
      <span>{getCategoryName(row)}</span>
    );
  }

  const options = getRowCategoryOptions(
    row,
    categories
  );

  const value = corrected
    ? rowCategoryMap[row.n] === null
      ? EMPTY_ROW_CATEGORY
      : rowCategoryMap[row.n]
    : DEFAULT_ROW_CATEGORY;

  return (
    <div className="im-row-category-editor">

      <select
        className="im-row-category-select"
        aria-label={
          "Category for transaction row " + row.n
        }
        value={value}
        disabled={confirming}
        onChange={event =>
          onChange(row, event.target.value)
        }
      >

        <option value={DEFAULT_ROW_CATEGORY}>
          Use category mapping
        </option>

        <option value={EMPTY_ROW_CATEGORY}>
          Uncategorized
        </option>

        {options.map(category => (
          <option
            key={category._id}
            value={String(category._id)}
          >
            {category.name}
          </option>
        ))}

      </select>

      <div className="im-row-category-caption">

        <span className="im-muted">
          {getCategoryName(row)}
        </span>

        {corrected && (
          <span className="im-pill valid">
            Corrected
          </span>
        )}

      </div>

    </div>
  );
}


// FINPILOT BULK CATEGORY CORRECTION

function getBulkEligibleRows(
  group,
  selected,
  rowCategoryMap
) {
  if (
    !group ||
    !Array.isArray(group.rows) ||
    !["income", "expense"].includes(group.type)
  ) {
    return [];
  }

  const counts = new Map();

  for (const row of group.rows) {
    if (!row) continue;

    counts.set(
      row.n,
      (counts.get(row.n) || 0) + 1
    );
  }

  return group.rows.filter(row =>
    row &&
    counts.get(row.n) === 1 &&
    row.data?.type === group.type &&
    canCorrectRow(row, selected) &&
    !hasRowCategory(rowCategoryMap, row.n)
  );
}

function applyBulkCategory(
  previous,
  group,
  value,
  categories,
  selected
) {
  if (
    value !== EMPTY_ROW_CATEGORY &&
    !isCategoryId(value)
  ) {
    return previous;
  }

  const eligible = getBulkEligibleRows(
    group,
    selected,
    previous
  );

  if (!eligible.length) {
    return previous;
  }

  // Reject an incompatible category before
  // changing any transaction.

  if (
    value !== EMPTY_ROW_CATEGORY &&
    !eligible.every(row =>
      getRowCategoryOptions(row, categories)
        .some(category =>
          String(category._id) === value
        )
    )
  ) {
    return previous;
  }

  const next = { ...previous };

  for (const row of eligible) {
    next[row.n] =
      value === EMPTY_ROW_CATEGORY
        ? null
        : value;
  }

  return next;
}


function BulkCategoryEditor({
  group,
  selected,
  categories,
  rowCategoryMap,
  onApply,
  confirming,
}) {
  const [value, setValue] = useState("");

  const eligible = getBulkEligibleRows(
    group,
    selected,
    rowCategoryMap
  );

  const protectedCount = group.rows.filter(row =>
    canCorrectRow(row, selected) &&
    hasRowCategory(rowCategoryMap, row.n)
  ).length;

  const options = getRowCategoryOptions(
    { data: { type: group.type } },
    categories
  );

  const validValue =
    value === EMPTY_ROW_CATEGORY ||
    options.some(category =>
      String(category._id) === value
    );

  return (
    <div className="im-bulk-category-editor">

      <div className="im-bulk-category-heading">

        <strong>Bulk category correction</strong>

        <p className="im-muted">
          Apply a category only to selected,
          uncorrected transactions in this group.
        </p>

      </div>

      <div className="im-bulk-category-controls">

        <select
          className="im-bulk-category-select"
          aria-label={
            "Bulk category for " + group.groupId
          }
          value={value}
          disabled={
            confirming ||
            eligible.length === 0
          }
          onChange={event =>
            setValue(event.target.value)
          }
        >

          <option value="">
            Choose a category
          </option>

          <option value={EMPTY_ROW_CATEGORY}>
            Uncategorized
          </option>

          {options.map(category => (
            <option
              key={category._id}
              value={String(category._id)}
            >
              {category.name}
            </option>
          ))}

        </select>

        <button
          type="button"
          className="im-btn primary"
          disabled={
            confirming ||
            !validValue ||
            eligible.length === 0
          }
          onClick={() => {
            if (
              confirming ||
              !validValue ||
              !eligible.length
            ) {
              return;
            }

            onApply(group.groupId, value);
            setValue("");
          }}
        >
          <ListChecks size={17} />
          Apply to {eligible.length} selected rows
        </button>

      </div>

      <div
        className="im-bulk-category-status"
        aria-live="polite"
      >

        <span className="im-muted">
          {eligible.length}
          {" eligible for bulk correction"}
        </span>

        {protectedCount > 0 && (
          <span className="im-muted">
            {protectedCount}
            {" existing correction(s) protected"}
          </span>
        )}

      </div>

      <p className="im-hint">
        Review the payment purpose before applying.
        Existing corrections will not be overwritten.
        To change a corrected row, use its individual
        category dropdown.
      </p>

    </div>
  );
}

function RecipientReviewPanel({
  groups,
  selected,
  currency,
  renderCategoryEditor,
  categories,
  rowCategoryMap,
  onApplyBulkCategory,
  confirming,
}) {
  if (!groups.length) {
    return null;
  }

  const groupedCount = groups.reduce(
    (total, group) =>
      total + group.rows.length,
    0
  );

  const selectedCount = groups.reduce(
    (total, group) =>
      total + group.rows.filter(
        row => selected.has(row.n)
      ).length,
    0
  );

  return (
    <div className="im-card im-account-card im-recipient-review">

      <div className="im-upload-heading">

        <div className="im-upload-heading-icon">
          <ListChecks size={23} />
        </div>

        <div>

          <h3 className="im-section-title">
            Recipient review groups
          </h3>

          <p className="im-muted">
            Review transactions with possible
            repeated recipients.
          </p>

        </div>

      </div>

      <div className="im-preview-stats">

        <StatCard
          label="Recipient groups"
          value={groups.length}
          Icon={ListChecks}
        />

        <StatCard
          label="Grouped transactions"
          value={groupedCount}
          Icon={FileCheck2}
        />

        <StatCard
          label="Selected group transactions"
          value={selectedCount}
          Icon={CheckCircle2}
        />

      </div>

      <div className="im-warn">
        These groups are possible recipient matches,
        not verified identities. Transactions in the
        same group may have different payment purposes.
        No categories are changed automatically.
      </div>

      <div className="im-stack">

        {groups.map((group, index) => {

          const included = group.rows.filter(
            row => selected.has(row.n)
          ).length;

          const total = group.rows.reduce(
            (sum, row) => {
              const amount = Number(
                row.data?.amount
              );

              return sum + (
                Number.isFinite(amount) &&
                amount >= 0
                  ? Math.round(amount * 100)
                  : 0
              );
            },
            0
          ) / 100;

          return (
            <details
              className="im-recipient-group"
              key={group.groupId}
            >

              <summary className="im-recipient-group-header">

                <div className="im-preview-table-header">

                  <div>

                    <strong>
                      Recipient group {index + 1}
                    </strong>

                    <p className="im-muted">
                      {group.rows.length} transactions
                      {" - "}
                      {included} selected
                      {" - "}
                      {formatLabel(group.type)}
                    </p>

                  </div>

                  <strong className={
                    group.type === "income"
                      ? "im-pos"
                      : "im-neg"
                  }>
                    {fmt(total, currency)}
                  </strong>

                </div>

              </summary>

              <p className="im-hint">
                {group.strength === "strong"
                  ? "Payment address match"
                  : "Composite recipient match"}
                {" - Review only"}
              </p>

              <BulkCategoryEditor
                group={group}
                selected={selected}
                categories={categories}
                rowCategoryMap={rowCategoryMap}
                onApply={onApplyBulkCategory}
                confirming={confirming}
              />

              <div className="im-table-wrap">

                <table className="im-table">

                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th className="right">Amount</th>
                      <th>Selection</th>
                    </tr>
                  </thead>

                  <tbody>

                    {group.rows.map(row => (
                      <tr key={row.n}>

                        <td>{row.n}</td>

                        <td>
                          {formatDate(row.data?.date)}
                        </td>

                        <td className="im-description-cell">
                          {row.data?.description || "—"}
                        </td>

                        <td>
                          {renderCategoryEditor(row)}
                        </td>

                        <td className="right">
                          {fmt(row.data?.amount, currency)}
                        </td>

                        <td>
                          <span className={
                            selected.has(row.n)
                              ? "im-pill valid"
                              : "im-muted"
                          }>
                            {selected.has(row.n)
                              ? "Selected"
                              : "Skipped"}
                          </span>
                        </td>

                      </tr>
                    ))}

                  </tbody>

                </table>

              </div>

            </details>
          );
        })}

      </div>

      <p className="im-hint">
        Group review does not confirm recipient
        ownership or enable automatic merchant learning.
      </p>

    </div>
  );
}



// FINPILOT PAYMENT INTELLIGENCE DISPLAY V1

function normalizePaymentIntelligence(
  intelligence,
  rows
) {
  if (
    !intelligence ||
    intelligence.enabled !== true
  ) {
    return null;
  }

  const result = {
    available: intelligence.available === true,
    classifications: [],
    repeatedRecipients: [],
    recurringPayments: [],
    analyzedTransactions: 0,
    classifiedTransactions: 0,
    recurringCount: 0,
    estimateCount: 0,
  };

  if (!result.available) {
    return result;
  }

  const rowMap = new Map();
  const rowCounts = new Map();

  for (const row of Array.isArray(rows) ? rows : []) {
    if (
      !row ||
      !Number.isSafeInteger(row.n) ||
      row.n < 1
    ) {
      continue;
    }

    rowCounts.set(
      row.n,
      (rowCounts.get(row.n) || 0) + 1
    );

    if (
      row.status === "valid" &&
      !row.duplicateOf &&
      !row.isDuplicate &&
      !row.excluded &&
      ["income", "expense"].includes(
        row.data?.type
      )
    ) {
      rowMap.set(row.n, row);
    }
  }

  function validRow(number, type) {
    return (
      Number.isSafeInteger(number) &&
      rowCounts.get(number) === 1 &&
      rowMap.get(number)?.data?.type === type
    );
  }

  function validFlags(item) {
    return Boolean(
      item &&
      item.reviewOnly === true &&
      item.ownershipVerified === false &&
      item.autoLearningEligible === false &&
      item.paymentPurposeConfirmed === false &&
      item.changesCategory === false &&
      item.changesTransactionType === false
    );
  }

  function safeCode(value) {
    return (
      typeof value === "string" &&
      /^[a-z][a-z0-9_]{0,79}$/.test(value)
    )
      ? value
      : "unknown";
  }

  function safeAmount(value) {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    )
      ? value
      : null;
  }

  function safeDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return null;
    }

    const date = new Date(
      value + "T00:00:00.000Z"
    );

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toISOString().slice(0, 10) === value
      ? value
      : null;
  }

  const seenRows = new Set();
  const classificationMap = new Map();

  for (const item of (
    Array.isArray(intelligence.rows)
      ? intelligence.rows
      : []
  )) {
    if (
      !validFlags(item) ||
      !validRow(item.rowNumber, item.type) ||
      seenRows.has(item.rowNumber)
    ) {
      continue;
    }

    seenRows.add(item.rowNumber);

    const classification =
      safeCode(item.classification);

    if (!classificationMap.has(classification)) {
      classificationMap.set(
        classification,
        {
          classification,
          rowNumbers: [],
        }
      );
    }

    classificationMap
      .get(classification)
      .rowNumbers.push(item.rowNumber);
  }

  result.classifications = [
    ...classificationMap.values()
  ].sort(
    (a, b) =>
      b.rowNumbers.length - a.rowNumbers.length
  );

  result.analyzedTransactions = seenRows.size;

  result.classifiedTransactions =
    result.classifications.reduce(
      (total, item) =>
        total + (
          item.classification !== "unknown"
            ? item.rowNumbers.length
            : 0
        ),
      0
    );

  const repeatedMap = new Map();
  const groupedRows = new Set();

  for (const group of (
    Array.isArray(intelligence.repeatedRecipients)
      ? intelligence.repeatedRecipients
      : []
  )) {
    if (
      !validFlags(group) ||
      typeof group.groupId !== "string" ||
      !/^repeated-recipient-\d+$/.test(group.groupId) ||
      repeatedMap.has(group.groupId) ||
      !["strong", "composite"].includes(group.strength) ||
      !Array.isArray(group.rowNumbers) ||
      group.count !== group.rowNumbers.length ||
      group.count < 2
    ) {
      continue;
    }

    const numbers = [...new Set(group.rowNumbers)];

    if (
      numbers.length !== group.count ||
      !numbers.every(number =>
        validRow(number, group.type) &&
        seenRows.has(number) &&
        !groupedRows.has(number)
      )
    ) {
      continue;
    }

    const normalized = {
      groupId: group.groupId,
      type: group.type,
      strength: group.strength,
      rowNumbers: numbers,
      count: numbers.length,
      totalAmount: safeAmount(group.totalAmount),
      averageAmount: safeAmount(group.averageAmount),
      evidenceStatus: safeCode(group.evidenceStatus),
    };

    repeatedMap.set(
      group.groupId,
      normalized
    );

    numbers.forEach(number =>
      groupedRows.add(number)
    );

    result.repeatedRecipients.push(normalized);
  }

  const recurringIds = new Set();

  const frequencies = [
    "daily",
    "weekly",
    "fortnightly",
    "monthly",
    "quarterly",
  ];

  for (const group of (
    Array.isArray(intelligence.recurringPayments)
      ? intelligence.recurringPayments
      : []
  )) {
    if (!validFlags(group)) {
      continue;
    }

    const parent = repeatedMap.get(group.groupId);

    if (
      !parent ||
      recurringIds.has(group.groupId) ||
      group.type !== parent.type ||
      group.strength !== parent.strength ||
      !Array.isArray(group.rowNumbers) ||
      group.rowNumbers.length !== parent.count ||
      group.transactionCount !== parent.count ||
      new Set(group.rowNumbers).size !== parent.count ||
      !group.rowNumbers.every(number =>
        parent.rowNumbers.includes(number)
      ) ||
      ![
        ...frequencies,
        "irregular",
        "insufficient_evidence",
      ].includes(group.frequency)
    ) {
      continue;
    }

    recurringIds.add(group.groupId);

    const recurringCandidate =
      group.recurringCandidate === true &&
      frequencies.includes(group.frequency) &&
      Number.isSafeInteger(group.distinctPaymentDates) &&
      group.distinctPaymentDates >= 3 &&
      group.distinctPaymentDates <= parent.count;

    const amountPattern = [
      "fixed",
      "approximately_fixed",
      "variable",
      "insufficient_evidence",
    ].includes(group.amountPattern)
      ? group.amountPattern
      : "insufficient_evidence";

    const lastDate =
      safeDate(group.lastPaymentDate);

    const nextDate =
      safeDate(group.estimatedNextDate);

    const estimateEligible =
      recurringCandidate &&
      group.estimateEligible === true &&
      group.estimateIsGuaranteed === false &&
      parent.strength === "strong" &&
      group.distinctPaymentDates >= 4 &&
      group.invalidDateCount === 0 &&
      group.multiplePaymentsOnSameDay === false &&
      ["fixed", "approximately_fixed"].includes(
        amountPattern
      ) &&
      Boolean(lastDate) &&
      Boolean(nextDate) &&
      nextDate > lastDate;

    result.recurringPayments.push({
      groupId: group.groupId,
      type: group.type,
      strength: group.strength,
      rowNumbers: parent.rowNumbers,
      transactionCount: parent.count,
      distinctPaymentDates:
        safeAmount(group.distinctPaymentDates),
      frequency: group.frequency,
      recurringCandidate,
      amountPattern,
      firstPaymentDate:
        safeDate(group.firstPaymentDate),
      lastPaymentDate: lastDate,
      medianPaymentAmount:
        safeAmount(group.medianPaymentAmount),
      estimatedNextDate:
        estimateEligible ? nextDate : null,
      estimatedNextAmount:
        estimateEligible
          ? safeAmount(group.estimatedNextAmount)
          : null,
    });
  }

  result.recurringCount =
    result.recurringPayments.filter(
      group => group.recurringCandidate
    ).length;

  result.estimateCount =
    result.recurringPayments.filter(
      group => Boolean(group.estimatedNextDate)
    ).length;

  return result;
}



function PaymentIntelligencePanel({
  intelligence,
  rows,
  selected,
  currency,
}) {
  const data = useMemo(
    () => normalizePaymentIntelligence(
      intelligence,
      rows
    ),
    [intelligence, rows]
  );

  if (!data) {
    return null;
  }

  if (!data.available) {
    return (
      <div className="im-card im-account-card">
        <h3 className="im-section-title">
          Automatic Payment Intelligence
        </h3>

        <p className="im-muted">
          Additional payment analysis is currently
          unavailable. The ordinary import preview
          is still available.
        </p>
      </div>
    );
  }

  const recurring =
    data.recurringPayments.filter(
      group => group.recurringCandidate
    );

  function selectionCount(numbers) {
    return numbers.filter(
      number => selected.has(number)
    ).length;
  }

  function groupLabel(group) {
    const index =
      data.repeatedRecipients.findIndex(
        item => item.groupId === group.groupId
      );

    return "Recipient pattern " + (index + 1);
  }

  return (
    <section className="im-card im-account-card im-payment-intelligence">

      <div className="im-upload-heading">

        <div className="im-upload-heading-icon">
          <ShieldCheck size={24} />
        </div>

        <div>
          <h3 className="im-section-title">
            Automatic Payment Intelligence
          </h3>

          <p className="im-muted">
            Payment classifications and historical
            patterns detected from your statement.
          </p>
        </div>

      </div>

      <div className="im-preview-stats">

        <StatCard
          label="Analyzed transactions"
          value={data.analyzedTransactions}
          Icon={FileCheck2}
        />

        <StatCard
          label="Recognized classifications"
          value={data.classifiedTransactions}
          Icon={CheckCircle2}
        />

        <StatCard
          label="Repeated recipients"
          value={data.repeatedRecipients.length}
          Icon={ListChecks}
        />

        <StatCard
          label="Recurring patterns"
          value={data.recurringCount}
          Icon={Wallet}
        />

      </div>

      <p className="im-hint">
        Analysis covers eligible transactions in
        the original server preview. Selection counts
        update below, but detected patterns and
        estimates are not recalculated when you
        deselect or recategorize transactions.
      </p>

      <div className="im-stack">

        <details className="im-recipient-group">

          <summary className="im-recipient-group-header">
            <strong>Payment classifications</strong>
            <p className="im-muted">
              {data.classifications.length}
              {" detected classification types"}
            </p>
          </summary>

          {data.classifications.length === 0 ? (
            <p className="im-muted">
              No eligible payment classifications
              were returned.
            </p>
          ) : (
            <div className="im-table-wrap">
              <table className="im-table">
                <thead>
                  <tr>
                    <th>Classification</th>
                    <th>Transactions</th>
                    <th>Selected</th>
                    <th>Statement rows</th>
                  </tr>
                </thead>

                <tbody>
                  {data.classifications.map(item => (
                    <tr key={item.classification}>
                      <td>
                        {formatLabel(item.classification)}
                      </td>
                      <td>{item.rowNumbers.length}</td>
                      <td>
                        {selectionCount(item.rowNumbers)}
                      </td>
                      <td>
                        {item.rowNumbers.join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="im-hint">
            A recognized payment method or recipient
            pattern does not necessarily reveal what
            the payment was for.
          </p>

        </details>

        <details className="im-recipient-group">

          <summary className="im-recipient-group-header">
            <strong>Repeated recipient analysis</strong>
            <p className="im-muted">
              {data.repeatedRecipients.length}
              {" possible recipient patterns"}
            </p>
          </summary>

          {data.repeatedRecipients.length === 0 ? (
            <p className="im-muted">
              No repeated recipient patterns
              were detected.
            </p>
          ) : (
            <div className="im-table-wrap">

              <table className="im-table">

                <thead>
                  <tr>
                    <th>Recipient pattern</th>
                    <th>Type</th>
                    <th>Match evidence</th>
                    <th>Transactions</th>
                    <th>Selected</th>
                    <th className="right">Total amount</th>
                    <th>Statement rows</th>
                  </tr>
                </thead>

                <tbody>

                  {data.repeatedRecipients.map(group => (
                    <tr key={group.groupId}>

                      <td>{groupLabel(group)}</td>

                      <td>{formatLabel(group.type)}</td>

                      <td>
                        {group.strength === "strong"
                          ? "Payment address match"
                          : "Partial recipient match"}
                      </td>

                      <td>{group.count}</td>

                      <td>
                        {selectionCount(group.rowNumbers)}
                      </td>

                      <td className="right">
                        {fmt(group.totalAmount, currency)}
                      </td>

                      <td>
                        {group.rowNumbers.join(", ")}
                      </td>

                    </tr>
                  ))}

                </tbody>

              </table>

            </div>
          )}

          <p className="im-hint">
            Recipient matches are not verified
            identities. Repeated payments may have
            different purposes.
          </p>

        </details>

        <details className="im-recipient-group">

          <summary className="im-recipient-group-header">
            <strong>Recurring payment analysis</strong>
            <p className="im-muted">
              {recurring.length}
              {" recurring patterns · "}
              {data.estimateCount}
              {" historical estimates"}
            </p>
          </summary>

          <div className="im-preview-selection-info">

            <span>
              <strong>
                {recurring.filter(
                  group => group.type === "income"
                ).length}
              </strong>
              {" recurring income patterns"}
            </span>

            <span>
              <strong>
                {recurring.filter(
                  group => group.type === "expense"
                ).length}
              </strong>
              {" recurring expense patterns"}
            </span>

          </div>

          {recurring.length === 0 ? (
            <p className="im-muted">
              No recurring patterns met the
              required evidence threshold.
            </p>
          ) : (
            <div className="im-stack">

              {recurring.map(group => (
                <div
                  className="im-recipient-group"
                  key={group.groupId}
                >

                  <h4 className="im-section-title">
                    {groupLabel(group)}
                    {" · "}
                    {formatLabel(group.type)}
                  </h4>

                  <div className="im-reconcile-list">

                    <div className="im-reconcile-row">
                      <span>Payment frequency</span>
                      <strong>
                        {formatLabel(group.frequency)}
                      </strong>
                    </div>

                    <div className="im-reconcile-row">
                      <span>Amount pattern</span>
                      <strong>
                        {formatLabel(group.amountPattern)}
                      </strong>
                    </div>

                    <div className="im-reconcile-row">
                      <span>Observed payment dates</span>
                      <strong>
                        {group.distinctPaymentDates}
                      </strong>
                    </div>

                    <div className="im-reconcile-row">
                      <span>Selected transactions</span>
                      <strong>
                        {selectionCount(group.rowNumbers)}
                        {" / "}
                        {group.transactionCount}
                      </strong>
                    </div>

                    <BalanceRow
                      label="Median payment per date"
                      value={group.medianPaymentAmount}
                      currency={currency}
                    />

                    <div className="im-reconcile-row">
                      <span>First observed payment</span>
                      <strong>
                        {formatDate(group.firstPaymentDate)}
                      </strong>
                    </div>

                    <div className="im-reconcile-row">
                      <span>Last observed payment</span>
                      <strong>
                        {formatDate(group.lastPaymentDate)}
                      </strong>
                    </div>

                    <div className="im-reconcile-row">
                      <span>Estimated next payment date</span>
                      <strong>
                        {group.estimatedNextDate
                          ? formatDate(group.estimatedNextDate)
                          : "Insufficient evidence"}
                      </strong>
                    </div>

                    <BalanceRow
                      label="Estimated next amount"
                      value={group.estimatedNextAmount}
                      currency={currency}
                    />

                  </div>

                  <p className="im-hint">
                    Statement rows:{" "}
                    {group.rowNumbers.join(", ")}
                  </p>

                  {group.estimatedNextDate && (
                    <p className="im-hint">
                      Estimate relative to the last
                      observed payment, not a confirmed
                      upcoming bill or scheduled payment.
                    </p>
                  )}

                </div>
              ))}

            </div>
          )}

        </details>

      </div>

      <div className="im-warn">
        This analysis does not change categories,
        transaction types or account balances.
        Payment purpose and recipient ownership
        are not automatically confirmed.
        No additional manual action is required.
      </div>

    </section>
  );
}


export default function ImportPreview({
  preview,
  onBack,
  onConfirm,
  confirming = false,
}) {
  const rows =
    preview?.rows || [];

  const summary =
    preview?.summary || {};

  const categoryNames =
    preview?.categoryNames || [];

  const categories =
    preview?.categories || [];

  const account =
    preview?.account || null;

  const reconciliation =
    preview?.reconciliation || null;

  const warnings =
    Array.isArray(preview?.warnings)
      ? preview.warnings
      : [];

  const willCreateAccount =
    account?.willBeCreated === true ||
    preview?.accountMode === "create_new";

  const currency =
    account?.currency || "INR";

  // ==========================================
  // TRANSACTION SELECTION
  // ==========================================

  const [selected, setSelected] =
    useState(
      () =>
        new Set(
          rows
            .filter(
              (row) =>
                row.status === "valid"
            )
            .map((row) => row.n)
        )
    );

  const [tab, setTab] =
    useState("all");

  const [page, setPage] =
    useState(1);

  const [dialog, setDialog] =
    useState(false);

  const [error, setError] =
    useState("");

  const [rowCategoryMap, setRowCategoryMap] =
    useState({});

  const [catMap, setCatMap] =
    useState(
      () =>
        Object.fromEntries(
          categoryNames.map((category) => [
            category.key,
            category.matchedId || "",
          ])
        )
    );

  // ==========================================
  // FILTERED ROWS
  // ==========================================

  const recipientReviewGroups = useMemo(
    () => buildReviewGroups(
      preview?.recipientReviewGroups,
      rows
    ),
    [preview?.recipientReviewGroups, rows]
  );

  const shown = useMemo(
    () =>
      rows.filter(
        (row) =>
          tab === "all" ||
          row.status === tab
      ),
    [rows, tab]
  );

  const pages = Math.max(
    Math.ceil(
      shown.length / PAGE_SIZE
    ),
    1
  );

  const currentPage =
    Math.min(page, pages);

  const pageRows = shown.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  // ==========================================
  // SELECTED FINANCIAL TOTALS
  // ==========================================

  const totals = useMemo(() => {
    let incomeCents = 0;
    let expenseCents = 0;
    let transfers = 0;
    let count = 0;
    let duplicates = 0;

    for (const row of rows) {
      if (
        !selected.has(row.n) ||
        row.status === "invalid"
      ) {
        continue;
      }

      const data = row.data || {};

      const amount = Number(
        data.amount
      );

      count++;

      if (row.status === "duplicate") {
        duplicates++;
      }

      if (data.type === "transfer") {
        transfers++;
        continue;
      }

      if (
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        continue;
      }

      const cents =
        Math.round(amount * 100);

      if (data.type === "income") {
        incomeCents += cents;
      }

      if (data.type === "expense") {
        expenseCents += cents;
      }
    }

    return {
      count,
      transfers,
      duplicates,
      income: incomeCents / 100,
      expenses: expenseCents / 100,
      net:
        (incomeCents - expenseCents) / 100,
    };
  }, [rows, selected]);

  const transferCount =
    summary.transfers ??
    rows.filter(
      (row) =>
        row.status === "valid" &&
        row.data?.type === "transfer"
    ).length;

  const skippedCount =
    rows.length - totals.count;

  const defaultSelectionChanged =
    rows.some(
      (row) =>
        (row.status === "valid") !==
        selected.has(row.n)
    );

  // ==========================================
  // SELECTION HANDLERS
  // ==========================================

  function toggle(n) {
    if (confirming) return;

    const row = rows.find(
      (item) => item.n === n
    );

    if (
      !row ||
      row.status === "invalid"
    ) {
      return;
    }

    setSelected((previous) => {
      const next = new Set(previous);

      if (next.has(n)) {
        next.delete(n);
      } else {
        next.add(n);
      }

      return next;
    });
  }

  function selectValidRows() {
    if (confirming) return;

    setSelected(
      new Set(
        rows
          .filter(
            (row) =>
              row.status === "valid"
          )
          .map((row) => row.n)
      )
    );
  }

  function clearSelection() {
    if (confirming) return;

    setSelected(new Set());
  }

  function changeTab(value) {
    setTab(value);
    setPage(1);
  }

  // ==========================================
  // CATEGORY DISPLAY
  // ==========================================

  function getCategoryName(row) {
    const data = row.data || {};

    if (data.type === "transfer") {
      return "—";
    }

    if (hasRowCategory(rowCategoryMap, row.n)) {
      const override = rowCategoryMap[row.n];

      if (override === null) {
        return "Uncategorized";
      }

      return (
        getRowCategoryOptions(row, categories)
          .find(category =>
            String(category._id) === override
          )?.name ||
        "Uncategorized"
      );
    }

    if (!data.category) {
      return "Uncategorized";
    }

    const normalized = String(
      data.category
    )
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/\s+/g, " ");

    const matchingEntry =
      categoryNames.find(
        (category) =>
          String(category.name || "")
            .toLowerCase()
            .trim()
            .replace(/&/g, "and")
            .replace(/\s+/g, " ") ===
            normalized &&
          category.type === data.type
      );

    if (!matchingEntry) {
      return data.category;
    }

    const selectedCategoryId =
      catMap[matchingEntry.key];

    if (!selectedCategoryId) {
      return "Uncategorized";
    }

    return (
      categories.find(
        (category) =>
          String(category._id) ===
          String(selectedCategoryId)
      )?.name ||
      "Uncategorized"
    );
  }

  function changeRowCategory(row, value) {
    if (confirming) return;

    setRowCategoryMap(previous =>
      updateRowCategory(
        previous,
        row,
        value,
        categories,
        selected
      )
    );
  }

  function changeGroupCategory(groupId, value) {
    if (confirming) return;

    const group = recipientReviewGroups.find(
      item => item.groupId === groupId
    );

    if (!group) return;

    setRowCategoryMap(previous =>
      applyBulkCategory(
        previous,
        group,
        value,
        categories,
        selected
      )
    );
  }

  function renderCategoryEditor(row) {
    return (
      <RowCategoryEditor
        row={row}
        selected={selected}
        categories={categories}
        rowCategoryMap={rowCategoryMap}
        getCategoryName={getCategoryName}
        onChange={changeRowCategory}
        confirming={confirming}
      />
    );
  }

  const selectedRowCategoryMap =
    buildSelectedRowCategoryMap(
      rowCategoryMap,
      rows,
      selected,
      categories
    );

  const correctedCount =
    Object.keys(selectedRowCategoryMap).length;

  // ==========================================
  // CONFIRM IMPORT
  // ==========================================

  async function confirm() {
    if (
      confirming ||
      totals.count === 0
    ) {
      return;
    }

    setError("");

    const payload = {
      excluded: rows
        .filter(
          (row) =>
            row.status === "valid" &&
            !selected.has(row.n)
        )
        .map((row) => row.n),

      includeDuplicates: rows
        .filter(
          (row) =>
            row.status === "duplicate" &&
            selected.has(row.n)
        )
        .map((row) => row.n),

      rowCategoryMap: selectedRowCategoryMap,

      categoryMap: Object.fromEntries(
        Object.entries(catMap).map(
          ([key, value]) => [
            key,
            value || null,
          ]
        )
      ),
    };

    try {
      await onConfirm(payload);
    } catch (err) {
      setError(
        err?.message ||
        "Unable to complete the import."
      );
    }
  }

  // ==========================================
  // COMPONENT UI
  // ==========================================

  return (
    <div className="im-stack">

      {/* PREVIEW HEADER */}

      <div className="im-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <FileCheck2 size={24} />
          </div>

          <div>

            <h3 className="im-section-title">
              Review your transactions
            </h3>

            <p className="im-muted">
              Verify your bank account, financial
              totals and transactions before
              confirming the import.
            </p>

          </div>

        </div>

      </div>

      {/* DETECTED ACCOUNT */}

      {account && (
        <div className="im-card im-account-card">

          <div className="im-preview-account-header">

            <div className="im-upload-heading-icon">
              <Landmark size={25} />
            </div>

            <div className="im-preview-account-name">

              <h3 className="im-section-title">
                {account.name || "Bank account"}
              </h3>

              <p className="im-muted">
                {formatLabel(account.type)}
                {" · "}
                {currency}
              </p>

            </div>

            <span className="im-pill valid">
              {willCreateAccount
                ? "New account"
                : "Existing account"}
            </span>

          </div>

          <div className="im-account-detection">

            <div className="im-detection-icon">
              <CheckCircle2 size={22} />
            </div>

            <div className="im-detection-content">

              <strong>
                {willCreateAccount
                  ? "Automatic account creation"
                  : "Import into existing account"}
              </strong>

              <p className="im-muted">
                {willCreateAccount
                  ? "FinPilot will create this account automatically when you confirm the import. No manual account creation is required."
                  : "The selected transactions will be saved into this existing account."}
              </p>

            </div>

          </div>

          <div className="im-meta-item">

            <span className="im-muted">
              {willCreateAccount
                ? "Initial account balance"
                : "Current account balance"}
            </span>

            <strong className="im-balance-value">
              {fmt(
                account.balance,
                currency
              )}
            </strong>

          </div>

        </div>
      )}

      {/* IMPORT STATISTICS */}

      <div className="im-preview-stats">

        <StatCard
          label="Total transactions"
          value={summary.total ?? rows.length}
          Icon={ListChecks}
        />

        <StatCard
          label="Ready to import"
          value={summary.valid ?? 0}
          tone="im-pos"
          Icon={CheckCircle2}
        />

        <StatCard
          label="Possible duplicates"
          value={summary.duplicate ?? 0}
          tone="im-amber"
          Icon={AlertTriangle}
        />

        <StatCard
          label="Invalid rows"
          value={summary.invalid ?? 0}
          tone="im-neg"
          Icon={X}
        />

      </div>

      {/* FINANCIAL OVERVIEW */}

      <div className="im-card im-account-card">

        <div className="im-upload-heading">

          <div className="im-upload-heading-icon">
            <Wallet size={23} />
          </div>

          <div>

            <h3 className="im-section-title">
              Selected transaction overview
            </h3>

            <p className="im-muted">
              Financial totals update automatically
              as you select or deselect transactions.
            </p>

          </div>

        </div>

        <div className="im-financial-grid">

          <div className="im-financial-item">

            <div className="im-financial-label">

              <ArrowDownLeft
                size={19}
                className="im-pos"
              />

              <span className="im-muted">
                Total income
              </span>

            </div>

            <strong className="im-pos">
              {fmt(totals.income, currency)}
            </strong>

          </div>

          <div className="im-financial-item">

            <div className="im-financial-label">

              <ArrowUpRight
                size={19}
                className="im-neg"
              />

              <span className="im-muted">
                Total expenses
              </span>

            </div>

            <strong className="im-neg">
              {fmt(totals.expenses, currency)}
            </strong>

          </div>

          <div className="im-financial-item">

            <div className="im-financial-label">

              <Wallet size={19} />

              <span className="im-muted">
                Net cash flow
              </span>

            </div>

            <strong
              className={
                totals.net >= 0
                  ? "im-pos"
                  : "im-neg"
              }
            >
              {totals.net > 0 ? "+" : ""}
              {fmt(totals.net, currency)}
            </strong>

          </div>

        </div>

        <div className="im-preview-selection-info">

          <span>
            <strong>{totals.count}</strong>
            {" selected"}
          </span>

          <span>
            <strong>{skippedCount}</strong>
            {" skipped"}
          </span>

          <span>
            <strong>{totals.transfers}</strong>
            {" transfers"}
          </span>

        </div>

        <p className="im-hint">
          Internal transfers are excluded from
          income and expense totals.
        </p>

      </div>

      {/* STATEMENT BALANCE RECONCILIATION */}

      {reconciliation && (
        <div className="im-card im-account-card">

          <div className="im-upload-heading">

            <div className="im-upload-heading-icon">
              <ShieldCheck size={24} />
            </div>

            <div>

              <h3 className="im-section-title">
                Statement balance reconciliation
              </h3>

              <p className="im-muted">
                Compare the extracted statement
                balances with the calculated
                transaction balance.
              </p>

            </div>

          </div>

          <div className="im-reconcile-list">

            <BalanceRow
              label="Opening balance"
              value={reconciliation.openingBalance}
              currency={currency}
            />

            <BalanceRow
              label="Income in preview"
              value={reconciliation.income}
              currency={currency}
              tone="im-pos"
            />

            <BalanceRow
              label="Expenses in preview"
              value={reconciliation.expenses}
              currency={currency}
              tone="im-neg"
            />

            <BalanceRow
              label="Calculated closing balance"
              value={
                reconciliation.calculatedClosingBalance
              }
              currency={currency}
            />

            <BalanceRow
              label="Statement closing balance"
              value={
                reconciliation.statementClosingBalance
              }
              currency={currency}
            />

            <BalanceRow
              label="Balance difference"
              value={reconciliation.difference}
              currency={currency}
              tone={
                reconciliation.reconciled === true
                  ? "im-pos"
                  : reconciliation.reconciled === false
                    ? "im-amber"
                    : ""
              }
            />

          </div>

          {defaultSelectionChanged ? (

            <div className="im-warn">

              <strong>
                Transaction selection changed
              </strong>

              <p>
                The reconciliation above represents
                the original server preview.
                Your final imported balance may
                differ because you changed the
                selected transactions.
              </p>

            </div>

          ) : reconciliation.reconciled === true ? (

            <div className="im-reconcile-status success">

              <CheckCircle2 size={20} />

              <div>

                <strong>
                  Statement balances match
                </strong>

                <p>
                  The calculated closing balance
                  matches the extracted statement
                  closing balance.
                </p>

              </div>

            </div>

          ) : reconciliation.reconciled === false ? (

            <div className="im-reconcile-status warning">

              <AlertTriangle size={20} />

              <div>

                <strong>
                  Balance difference detected
                </strong>

                <p>
                  Review the opening balance,
                  transaction amounts, duplicates
                  and missing rows before importing.
                </p>

              </div>

            </div>

          ) : (

            <div className="im-warn">
              Statement reconciliation is unavailable
              because the required balance information
              could not be determined.
            </div>

          )}

        </div>
      )}

      {/* SERVER WARNINGS */}

      {warnings.length > 0 && (
        <div className="im-card im-account-card">

          <h3 className="im-section-title">
            <AlertTriangle
              size={19}
              className="im-amber"
            />
            Import review notes
          </h3>

          {warnings.map((warning, index) => (
            <div
              key={index}
              className="im-warn"
            >
              {String(warning)}
            </div>
          ))}

        </div>
      )}

      {/* CATEGORY MAPPING */}

      {categoryNames.length > 0 && (
        <div className="im-card im-account-card">

          <h3 className="im-section-title">
            Transaction categories
          </h3>

          <p className="im-muted">
            Review the automatically matched
            categories. These mappings apply to
            every row with the same category.
            Use individual transaction dropdowns
            to correct specific rows instead.
          </p>

          <div className="im-map-grid">

            {categoryNames.map((category) => (
              <div
                className="im-field"
                key={category.key}
              >

                <label className="im-label">

                  {category.name}

                  <span className="im-muted">
                    {" "}
                    ({category.count} rows)
                  </span>

                </label>

                <select
                  value={
                    catMap[category.key] || ""
                  }
                  disabled={confirming}
                  onChange={(event) =>
                    setCatMap((previous) => ({
                      ...previous,
                      [category.key]:
                        event.target.value,
                    }))
                  }
                >

                  <option value="">
                    Uncategorized
                  </option>

                  {categories
                    .filter(
                      (item) =>
                        !item.type ||
                        item.type === category.type
                    )
                    .map((item) => (
                      <option
                        key={item._id}
                        value={item._id}
                      >
                        {item.name}
                      </option>
                    ))}

                </select>

              </div>
            ))}

          </div>

        </div>
      )}

      {/* AUTOMATIC PAYMENT INTELLIGENCE */}

      <PaymentIntelligencePanel
        intelligence={preview?.recipientIntelligence}
        rows={rows}
        selected={selected}
        currency={currency}
      />

      {/* RECIPIENT REVIEW GROUPS */}

      <RecipientReviewPanel
        groups={recipientReviewGroups}
        selected={selected}
        currency={currency}
        renderCategoryEditor={renderCategoryEditor}
        categories={categories}
        rowCategoryMap={rowCategoryMap}
        onApplyBulkCategory={changeGroupCategory}
        confirming={confirming}
      />

      {/* TRANSFER INFORMATION */}

      {transferCount > 0 && (
        <div className="im-card">

          <div className="im-upload-heading">

            <div className="im-upload-heading-icon">
              <ArrowLeftRight size={23} />
            </div>

            <div>

              <h3 className="im-section-title">
                Bank transfers detected
              </h3>

              <p className="im-muted">
                FinPilot will debit the source
                account and credit the destination
                account for selected transfers.
                Transfers are not counted as income
                or expenses.
              </p>

            </div>

          </div>

        </div>
      )}

      {/* TRANSACTION TABLE */}

      <div className="im-card im-account-card">

        <div className="im-preview-table-header">

          <div>

            <h3 className="im-section-title">
              Transaction preview
            </h3>

            <p className="im-muted">
              {totals.count} of {rows.length}
              {" transactions selected"}
            </p>

          </div>

          <div className="im-selection-actions">

            <button
              type="button"
              className="im-btn ghost"
              onClick={selectValidRows}
              disabled={confirming}
            >
              Select valid
            </button>

            <button
              type="button"
              className="im-btn ghost"
              onClick={clearSelection}
              disabled={confirming}
            >
              Clear selection
            </button>

          </div>

        </div>

        <div className="im-row-correction-info">

          <p className="im-hint">
            Change a category directly in a selected
            transaction row. Individual corrections
            override the general category mapping.
          </p>

          <p className="im-muted">
            <strong>{correctedCount}</strong>
            {" selected transaction(s) corrected"}
          </p>

          {Object.keys(rowCategoryMap).length > 0 && (
            <button
              type="button"
              className="im-btn ghost"
              disabled={confirming}
              onClick={() => setRowCategoryMap({})}
            >
              Reset all category corrections
            </button>
          )}

        </div>

        {/* FILTER TABS */}

        <div className="im-tabs">

          {[
            [
              "all",
              `All (${summary.total ?? rows.length})`,
            ],
            [
              "valid",
              `Valid (${summary.valid ?? 0})`,
            ],
            [
              "duplicate",
              `Duplicates (${summary.duplicate ?? 0})`,
            ],
            [
              "invalid",
              `Invalid (${summary.invalid ?? 0})`,
            ],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={
                `im-tab ${
                  tab === key ? "active" : ""
                }`
              }
              aria-pressed={tab === key}
              onClick={() => changeTab(key)}
            >
              {label}
            </button>
          ))}

        </div>

        {/* TRANSACTION ROWS */}

        <div className="im-table-wrap">

          <table className="im-table im-preview-table">

            <thead>

              <tr>
                <th>Select</th>
                <th>Row</th>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Payment method</th>
                <th>Type</th>
                <th>Source account</th>
                <th>Destination account</th>
                <th className="right">Amount</th>
                <th>Status</th>
              </tr>

            </thead>

            <tbody>

              {pageRows.map((row) => {
                const data = row.data || {};

                const isTransfer =
                  data.type === "transfer";

                return (
                  <tr
                    key={row.n}
                    className={
                      row.status === "invalid"
                        ? "bad"
                        : ""
                    }
                  >

                    <td>

                      <input
                        type="checkbox"
                        checked={
                          selected.has(row.n)
                        }
                        disabled={
                          confirming ||
                          row.status === "invalid"
                        }
                        onChange={() =>
                          toggle(row.n)
                        }
                        aria-label={
                          `Include row ${row.n}`
                        }
                      />

                    </td>

                    <td>{row.n}</td>

                    <td>
                      {formatDate(data.date)}
                    </td>

                    <td className="im-description-cell">
                      {data.description || "—"}
                    </td>

                    <td>
                      {renderCategoryEditor(row)}
                    </td>

                    <td>
                      {formatLabel(
                        data.payment_method
                      )}
                    </td>

                    <td>

                      <span
                        className={
                          `im-transaction-type ${
                            data.type || ""
                          }`
                        }
                      >
                        {formatLabel(data.type)}
                      </span>

                    </td>

                    <td>
                      {isTransfer
                        ? data.source_account || "—"
                        : "—"}
                    </td>

                    <td>
                      {isTransfer
                        ? data.destination_account || "—"
                        : "—"}
                    </td>

                    <td
                      className={
                        `right im-transaction-amount ${
                          data.type === "income"
                            ? "im-pos"
                            : data.type === "expense"
                              ? "im-neg"
                              : ""
                        }`
                      }
                    >
                      {data.amount != null &&
                        data.type === "income"
                        ? "+"
                        : ""}

                      {data.amount != null &&
                        data.type === "expense"
                        ? "−"
                        : ""}

                      {fmt(
                        data.amount,
                        currency
                      )}
                    </td>

                    <td>

                      <span
                        className={
                          `im-pill ${row.status}`
                        }
                      >

                        {row.status === "duplicate"
                          ? row.duplicateOf === "file"
                            ? "Repeat in file"
                            : "Already exists"
                          : formatLabel(row.status)}

                      </span>

                      {(row.errors || []).map(
                        (message, index) => (
                          <div
                            key={index}
                            className="im-row-error"
                          >
                            {message}
                          </div>
                        )
                      )}

                    </td>

                  </tr>
                );
              })}

              {pageRows.length === 0 && (
                <tr>

                  <td
                    colSpan={11}
                    className="im-empty-table"
                  >

                    <FileCheck2 size={28} />

                    <p>
                      No transactions in this view.
                    </p>

                  </td>

                </tr>
              )}

            </tbody>

          </table>

        </div>

        {/* PAGINATION */}

        <div className="im-pager">

          <button
            type="button"
            className="im-btn ghost"
            disabled={currentPage <= 1}
            onClick={() =>
              setPage(currentPage - 1)
            }
          >
            <ChevronLeft size={16} />
            Previous
          </button>

          <span className="im-muted">
            Page {currentPage} of {pages}
          </span>

          <button
            type="button"
            className="im-btn ghost"
            disabled={currentPage >= pages}
            onClick={() =>
              setPage(currentPage + 1)
            }
          >
            Next
            <ChevronRight size={16} />
          </button>

        </div>

        <p className="im-hint">
          Invalid rows cannot be imported.
          Duplicate transactions are skipped
          unless you explicitly select them.
        </p>

        {totals.duplicates > 0 && (
          <div className="im-warn">
            You selected {totals.duplicates}
            {" possible duplicate transaction(s). "}
            Importing them may count the same
            transaction more than once.
          </div>
        )}

      </div>

      {/* FINAL ACTIONS */}

      <div className="im-card">

        <div className="im-confirm-info">

          <ShieldCheck
            size={20}
            className="im-pos"
          />

          <p className="im-muted">
            Your account and transactions will
            be saved only after final confirmation.
          </p>

        </div>

        <div className="im-actions spread">

          <button
            type="button"
            className="im-btn ghost"
            disabled={confirming}
            onClick={onBack}
          >
            <ArrowLeft size={16} />
            Back to mapping
          </button>

          <button
            type="button"
            className="im-btn primary"
            disabled={
              totals.count === 0 ||
              confirming
            }
            onClick={() => {
              setError("");
              setDialog(true);
            }}
          >

            <CheckCircle2 size={17} />

            {willCreateAccount
              ? "Create account & import "
              : "Import "}

            {totals.count}

            {" transaction"}

            {totals.count === 1 ? "" : "s"}

          </button>

        </div>

      </div>

      {/* CONFIRMATION MODAL */}

      {dialog && (
        <div
          className="im-overlay"
          onClick={() => {
            if (!confirming) {
              setDialog(false);
            }
          }}
        >

          <div
            className="im-modal im-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="im-confirm-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="im-modal-head">

              <h3 id="im-confirm-title">
                Confirm import
              </h3>

              <button
                type="button"
                className="im-icon-btn"
                disabled={confirming}
                onClick={() => setDialog(false)}
                aria-label="Close confirmation"
              >
                <X size={19} />
              </button>

            </div>

            <div className="im-confirm-modal-icon">
              <CheckCircle2 size={34} />
            </div>

            <h3 className="im-confirm-modal-title">
              {willCreateAccount
                ? "Create account and import?"
                : "Import selected transactions?"}
            </h3>

            <p className="im-muted">

              {willCreateAccount
                ? "A new bank account will be created automatically."
                : "The selected transactions will be added to your account."}

            </p>

            {account && (
              <div className="im-modal-account">

                <Landmark size={21} />

                <div>

                  <strong>
                    {account.name}
                  </strong>

                  <span className="im-muted">
                    {formatLabel(account.type)}
                    {" · "}
                    {currency}
                  </span>

                </div>

              </div>
            )}

            <div className="im-modal-details">

              <div className="im-reconcile-row">

                <span>Transactions</span>

                <strong>
                  {totals.count}
                </strong>

              </div>

              <BalanceRow
                label="Total income"
                value={totals.income}
                currency={currency}
                tone="im-pos"
              />

              <BalanceRow
                label="Total expenses"
                value={totals.expenses}
                currency={currency}
                tone="im-neg"
              />

              <div className="im-reconcile-row">

                <span>Transfers</span>

                <strong>
                  {totals.transfers}
                </strong>

              </div>

              <div className="im-reconcile-row">

                <span>Skipped rows</span>

                <strong>
                  {skippedCount}
                </strong>

              </div>

            </div>

            {correctedCount > 0 && (
              <div className="im-reconcile-row">
                <span>Category corrections</span>
                <strong>{correctedCount}</strong>
              </div>
            )}

            {totals.duplicates > 0 && (
              <div className="im-warn">
                {totals.duplicates}
                {" possible duplicate transaction(s) "}
                will also be imported.
              </div>
            )}

            {error && (
              <div
                className="im-upload-error"
                role="alert"
              >
                <AlertTriangle size={18} />
                <p>{error}</p>
              </div>
            )}

            <div className="im-actions">

              <button
                type="button"
                className="im-btn ghost"
                disabled={confirming}
                onClick={() => setDialog(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="im-btn primary"
                disabled={
                  confirming ||
                  totals.count === 0
                }
                onClick={confirm}
              >

                {confirming ? (

                  <Loader2
                    size={17}
                    className="im-spin"
                  />

                ) : (

                  <CheckCircle2 size={17} />

                )}

                {confirming
                  ? "Importing..."
                  : "Confirm import"}

              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}