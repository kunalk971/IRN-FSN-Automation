import type { RawRow } from "@/lib/reconciliation";
import type { MasterMappingRow } from "@/lib/workbook-parsers";

export type FsnVerificationRow = {
  key: string;
  supplierName: string;
  itemDescription: string;
  sourceCategory: string;
  masterCategory: string;
  status: "true" | "false";
  sheetCategoryCheck: string;
  existingStatus: string;
};

export type FsnVerificationResult = {
  summary: {
    totalRows: number;
    trueRows: number;
    falseRows: number;
    mappedRows: number;
  };
  rows: FsnVerificationRow[];
};

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function normalizeValue(value: string) {
  return normalizeHeader(value);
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

function textValue(row: RawRow, candidates: string[]) {
  return String(pickValue(row, candidates) ?? "").trim();
}

export function verifyFsnWorkbook(
  fsnRows: RawRow[],
  masterRows: MasterMappingRow[]
): FsnVerificationResult {
  const masterMap = new Map<string, string>();
  for (const row of masterRows) {
    if (!masterMap.has(row.key.trim())) {
      masterMap.set(row.key.trim(), row.category.trim());
    }
  }

  const rows: FsnVerificationRow[] = fsnRows
    .map((row) => {
      const key = textValue(row, ["FSN", "Material Code", "SKU/ASIN"]);
      const sourceCategory = textValue(row, ["Categories", "Category"]);
      const masterCategory = masterMap.get(key) ?? "";
      const itemDescription = textValue(row, ["Item Description", "Description"]);
      const supplierName = textValue(row, ["Supplier Name", "Brand Name"]);
      const sheetCategoryCheck = textValue(row, ["Category Check"]);
      const existingStatus = textValue(row, ["T/F"]);
      const status: FsnVerificationRow["status"] =
        masterCategory && normalizeValue(sourceCategory) === normalizeValue(masterCategory)
          ? "true"
          : "false";

      return {
        key,
        supplierName,
        itemDescription,
        sourceCategory,
        masterCategory,
        status,
        sheetCategoryCheck,
        existingStatus
      };
    })
    .filter((row) => row.key);

  return {
    summary: {
      totalRows: rows.length,
      trueRows: rows.filter((row) => row.status === "true").length,
      falseRows: rows.filter((row) => row.status === "false").length,
      mappedRows: rows.filter((row) => row.masterCategory).length
    },
    rows
  };
}
