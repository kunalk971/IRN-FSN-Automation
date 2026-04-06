"use server";

import * as XLSX from "xlsx";
import type { RawRow } from "@/lib/reconciliation";

export type ParsedWorkbook = {
  sheetNames: string[];
  fsnSheetName?: string;
  irnSheetName?: string;
  fsnRows: RawRow[];
  irnRows: RawRow[];
};

function normalizeName(value: string) {
  return value.toLowerCase().trim();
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

export async function parseWorkbook(
  buffer: ArrayBuffer
): Promise<ParsedWorkbook> {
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
    
    // Convert all values to serializable primitives
    return rows.map(row => {
      const serialized: any = {};
      for (const [key, value] of Object.entries(row)) {
        if (value === null || value === undefined) {
          serialized[key] = "";
        } else if (typeof value === "object") {
          // Convert Date objects and other objects to strings
          serialized[key] = String(value);
        } else {
          serialized[key] = value;
        }
      }
      return serialized as RawRow;
    });
  }

  return {
    sheetNames: workbook.SheetNames,
    fsnSheetName,
    irnSheetName,
    fsnRows: parseSheet(fsnSheetName),
    irnRows: parseSheet(irnSheetName)
  };
}
