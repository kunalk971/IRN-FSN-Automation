import type { RawRow } from "@/lib/reconciliation";

export type ParsedWorkbook = {
  sheetNames: string[];
  fsnSheetName?: string;
  irnSheetName?: string;
  fsnRows: RawRow[];
  irnRows: RawRow[];
};

export type MasterMappingRow = {
  key: string;
  category: string;
  sheetName: string;
};

export type ParsedMasterWorkbook = {
  fileSheetNames: string[];
  mappingSheetNames: string[];
  rows: MasterMappingRow[];
};

export type ParsedVerificationWorkbook = {
  sheetNames: string[];
  fsnSheetName?: string;
  rows: RawRow[];
};

type XlsxModule = typeof import("xlsx");

function normalizeName(value: string) {
  return value.toLowerCase().trim();
}

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function findSheet(sheetNames: string[], kind: "fsn" | "irn") {
  const direct = sheetNames.find((sheetName) => {
    const name = normalizeName(sheetName);
    return name === kind || name.startsWith(`${kind} `) || name.includes(` ${kind}`);
  });

  if (direct) {
    return direct;
  }

  return sheetNames.find((sheetName) => {
    const name = normalizeName(sheetName);
    return (
      name.includes(kind) &&
      !name.includes("pivot") &&
      !name.includes("reco") &&
      !name.includes("recon")
    );
  });
}

async function loadXlsx(): Promise<XlsxModule> {
  return import("xlsx");
}

function serializeRows(rows: RawRow[]) {
  return rows.map((row) => {
    const serialized: RawRow = {};
    for (const [key, value] of Object.entries(row)) {
      if (value === null || value === undefined) {
        serialized[key] = "";
      } else if (typeof value === "object") {
        serialized[key] = String(value);
      } else {
        serialized[key] = value;
      }
    }
    return serialized;
  });
}

export async function parseReconciliationWorkbook(
  buffer: ArrayBuffer
): Promise<ParsedWorkbook> {
  const XLSX = await loadXlsx();
  const workbook = XLSX.read(buffer, { type: "array" });

  const fsnSheetName = findSheet(workbook.SheetNames, "fsn");
  const irnSheetName = findSheet(workbook.SheetNames, "irn");

  if (!fsnSheetName || !irnSheetName) {
    throw new Error("Workbook must contain separate FSN and IRN sheets.");
  }

  function parseSheet(sheetName: string) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<RawRow>(sheet, {
      defval: "",
      raw: true
    });

    return serializeRows(rows);
  }

  return {
    sheetNames: workbook.SheetNames,
    fsnSheetName,
    irnSheetName,
    fsnRows: parseSheet(fsnSheetName),
    irnRows: parseSheet(irnSheetName)
  };
}//

function detectHeaderRow(rows: unknown[][], requiredHeaders: string[]) {
  for (let index = 0; index < Math.min(rows.length, 8); index += 1) {
    const row = rows[index].map((cell) => normalizeHeader(String(cell ?? "")));
    const matches = requiredHeaders.every((header) => row.includes(normalizeHeader(header)));
    if (matches) {
      return index;
    }
  }
  return -1;
}

function sheetToObjects(
  XLSX: XlsxModule,
  sheet: unknown,
  requiredHeaders: string[]
) {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet as Parameters<typeof XLSX.utils.sheet_to_json>[0], {
    header: 1,
    defval: "",
    raw: true
  });
  const headerRowIndex = detectHeaderRow(matrix, requiredHeaders);
  if (headerRowIndex === -1) {
    return [];
  }

  const header = matrix[headerRowIndex].map((cell) => String(cell ?? ""));
  const objects = matrix.slice(headerRowIndex + 1).map((row) => {
    const entry: RawRow = {};
    header.forEach((key, index) => {
      if (!key) {
        return;
      }
      entry[key] = row[index] as string | number | null | undefined;
    });
    return entry;
  });

  return serializeRows(
    objects.filter((row) =>
      Object.values(row).some((value) => String(value ?? "").trim() !== "")
    )
  );
}

export async function parseVerificationWorkbook(
  buffer: ArrayBuffer
): Promise<ParsedVerificationWorkbook> {
  const XLSX = await loadXlsx();
  const workbook = XLSX.read(buffer, { type: "array" });
  const fsnSheetName = findSheet(workbook.SheetNames, "fsn");

  if (!fsnSheetName) {
    throw new Error("Verification workbook must contain an FSN sheet.");
  }

  const rows = sheetToObjects(XLSX, workbook.Sheets[fsnSheetName], ["FSN", "Categories"]);

  if (rows.length === 0) {
    throw new Error("Unable to detect the FSN data header row in the verification workbook.");
  }

  return {
    sheetNames: workbook.SheetNames,
    fsnSheetName,
    rows
  };
}

const masterKeyCandidates = ["FSN", "Material Code", "SKU/ASIN", "SKU ASIN"];
const masterCategoryCandidates = [
  "Category",
  "Sub Catagory",
  "Sub Category",
  "DT",
  "Whirlpool",
  "Vertical",
  "Super Category"
];

function pickColumn(headers: string[], candidates: string[]) {
  for (const candidate of candidates) {
    const wanted = normalizeHeader(candidate);
    const match = headers.find((header) => normalizeHeader(header) === wanted);
    if (match) {
      return match;
    }
  }
  return undefined;
}

export async function parseMasterWorkbook(
  buffer: ArrayBuffer
): Promise<ParsedMasterWorkbook> {
  const XLSX = await loadXlsx();
  const workbook = XLSX.read(buffer, { type: "array" });
  const rows: MasterMappingRow[] = [];
  const mappingSheetNames: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const parsedRows = sheetToObjects(XLSX, workbook.Sheets[sheetName], masterKeyCandidates);
    if (parsedRows.length === 0) {
      continue;
    }

    const headers = Object.keys(parsedRows[0] ?? {});
    const keyColumn = pickColumn(headers, masterKeyCandidates);
    const categoryColumn = pickColumn(headers, masterCategoryCandidates);

    if (!keyColumn || !categoryColumn) {
      continue;
    }

    mappingSheetNames.push(sheetName);

    for (const row of parsedRows) {
      const key = String(row[keyColumn] ?? "").trim();
      const category = String(row[categoryColumn] ?? "").trim();
      if (!key || !category || normalizeName(category) === "na") {
        continue;
      }
      rows.push({ key, category, sheetName });
    }
  }

  if (rows.length === 0) {
    throw new Error("Unable to find a usable key/category mapping in the selected master workbook.");
  }

  return {
    fileSheetNames: workbook.SheetNames,
    mappingSheetNames,
    rows
  };
}
