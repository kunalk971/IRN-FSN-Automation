export type RawRow = Record<string, string | number | null | undefined>;

export type MetricBundle = {
  invoiceQty: number;
  receivedQty: number;
  rejectedQty: number;
  amount: number;
};

export type ReconRow = {
  key: string;
  fsnDate?: string;
  irnDate?: string;
  fsn: MetricBundle;
  irn: MetricBundle;
  diff: MetricBundle;
  status: "match" | "mismatch";
};

export type ReconSummary = {
  irnKeys: number;
  matchedKeys: number;     
  mismatches: number;
};

export type ReconResult = {
  summary: ReconSummary;
  rows: ReconRow[];
};

type NormalizedMap = {
  key: string;
  date?: string;
  metrics: MetricBundle;
};

const EPSILON = 0.01;

function roundWhole(value: number) {
  return Math.round(value);
}

function isRoundedEqual(left: number, right: number) {
  return roundWhole(left) === roundWhole(right);
}

const fsnFieldMap = {
  key: ["IRN Number/DOC. ID", "IRN Number", "DOC. ID", "Doc ID"],
  date: ["IRN Creation Date", "IRN Date", "Invoice date"],
  invoiceQty: ["FSN INVOICE QTY", "Invoice Qty", "FSN Invoice Qty"],
  receivedQty: ["FSN Received qty", "Received Qty", "FSN Received Qty"],
  rejectedQty: ["FSN Rejected Qty", "Reject Qty", "Rejected Qty"],
  amount: ["Received Qty Amt", "Invoice Amt", "Amount"]
};

const irnFieldMap = {
  key: ["IRN Number", "IRN Number/DOC. ID", "DOC. ID"],
  date: ["IRN Date", "IRN Creation Date", "Invoice Date"],
  invoiceQty: ["Total Invoice Qty", "Invoice Qty"],
  receivedQty: ["Total Received Qty", "Received Qty"],
  rejectedQty: ["Reject ", "Reject Qty", "Rejected Qty"],
  amount: ["Invoice Amount", "Amount"]
};

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function pickValue(row: RawRow, candidates: string[]) {
  const entries = Object.entries(row);
  for (const candidate of candidates) {
    const wanted = normalizeHeader(candidate);
    const found = entries.find(([key]) => normalizeHeader(key) === wanted);
    if (found) {
      return found[1];
    }
  }
  return undefined;
}

function toNumber(value: string | number | null | undefined) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (!value) {
    return 0;
  }
  const cleaned = String(value).replace(/,/g, "").trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toKey(value: string | number | null | undefined) {
  return String(value ?? "").trim();
}

function toDateLabel(value: string | number | null | undefined) {
  if (typeof value === "number" && value > 30000) {
    const start = new Date(Date.UTC(1899, 11, 30));
    start.setUTCDate(start.getUTCDate() + value);
    return start.toISOString().slice(0, 10);
  }

  const text = String(value ?? "").trim();
  return text || undefined;
}

function aggregateRows(rows: RawRow[], fieldMap: typeof fsnFieldMap | typeof irnFieldMap) {
  const aggregated = new Map<string, NormalizedMap>();

  for (const row of rows) {
    const key = toKey(pickValue(row, fieldMap.key));
    if (!key) {
      continue;
    }

    const current = aggregated.get(key) ?? {
      key,
      date: undefined,
      metrics: {
        invoiceQty: 0,
        receivedQty: 0,
        rejectedQty: 0,
        amount: 0
      }
    };

    current.date ||= toDateLabel(pickValue(row, fieldMap.date));
    current.metrics.invoiceQty += toNumber(pickValue(row, fieldMap.invoiceQty));
    current.metrics.receivedQty += toNumber(pickValue(row, fieldMap.receivedQty));
    current.metrics.rejectedQty += toNumber(pickValue(row, fieldMap.rejectedQty));
    current.metrics.amount += toNumber(pickValue(row, fieldMap.amount));

    aggregated.set(key, current);
  }

  return aggregated;
}

function subtractMetrics(left: MetricBundle, right: MetricBundle): MetricBundle {
  return {
    invoiceQty: left.invoiceQty - right.invoiceQty,
    receivedQty: left.receivedQty - right.receivedQty,
    rejectedQty: left.rejectedQty - right.rejectedQty,
    amount: left.amount - right.amount
  };
}

export function reconcileData(fsnRows: RawRow[], irnRows: RawRow[]): ReconResult {
  const fsnMap = aggregateRows(fsnRows, fsnFieldMap);
  const irnMap = aggregateRows(irnRows, irnFieldMap);
  const rows: ReconRow[] = [...irnMap.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((key) => {
      const fsn = fsnMap.get(key);
      const irn = irnMap.get(key);
      const fsnMetrics = fsn?.metrics ?? {
        invoiceQty: 0,
        receivedQty: 0,
        rejectedQty: 0,
        amount: 0
      };
      const irnMetrics = irn?.metrics ?? {
        invoiceQty: 0,
        receivedQty: 0,
        rejectedQty: 0,
        amount: 0
      };
      const diff = subtractMetrics(irnMetrics, fsnMetrics);

      const status: ReconRow["status"] =
        isRoundedEqual(irnMetrics.invoiceQty, fsnMetrics.invoiceQty) &&
        isRoundedEqual(irnMetrics.receivedQty, fsnMetrics.receivedQty) &&
        isRoundedEqual(irnMetrics.rejectedQty, fsnMetrics.rejectedQty) &&
        isRoundedEqual(irnMetrics.amount, fsnMetrics.amount)
          ? "match"
          : "mismatch";

      return {
        key,
        fsnDate: fsn?.date,
        irnDate: irn?.date,
        fsn: fsnMetrics,
        irn: irnMetrics,
        diff,
        status
      };
    });

  const summary: ReconSummary = {
    irnKeys: irnMap.size,
    matchedKeys: rows.filter((row) => row.status === "match").length,
    mismatches: rows.filter((row) => row.status !== "match").length
  };

  return { summary, rows };
}
