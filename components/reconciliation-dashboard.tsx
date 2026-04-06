"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { AlertTriangle, FileSpreadsheet, ScanSearch, UploadCloud } from "lucide-react";
import { parseWorkbook } from "@/lib/file-parser";
import { reconcileData, type ReconResult } from "@/lib/reconciliation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";

type UploadState = {
  fileName?: string;
  sheetNames: string[];
  fsnSheetName?: string;
  irnSheetName?: string;
  fsnRowCount: number;
  irnRowCount: number;
};


function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2
  }).format(value);
}

function formatWholeNumber(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0
  }).format(Math.round(value));
}

function isRoundedAmountMatch(value: number) {
  return Math.round(value) === 0;
}

function statusVariant(status: ReconResult["rows"][number]["status"]) {
  switch (status) {
    case "match":
      return "success";
    case "mismatch":
      return "warning";
    default:
      return "destructive";
  }
}

function statusLabel(status: ReconResult["rows"][number]["status"]) {
  switch (status) {
    case "match":
      return "Match";
    case "mismatch":
      return "Mismatch";
  }
}

export function ReconciliationDashboard() {
  const [uploadState, setUploadState] = useState<UploadState>({
    sheetNames: [],
    fsnRowCount: 0,
    irnRowCount: 0
  });
  const [recon, setRecon] = useState<ReconResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const mismatches = useMemo(
    () => recon?.rows.filter((row) => row.status !== "match") ?? [],
    [recon]
  );

  async function handleUpload(file: File | null) {
    if (!file) {
      return;
    }

    setError(null);
    setRecon(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = await parseWorkbook(buffer);
      setUploadState({
        fileName: file.name,
        sheetNames: workbook.sheetNames,
        fsnSheetName: workbook.fsnSheetName,
        irnSheetName: workbook.irnSheetName,
        fsnRowCount: workbook.fsnRows.length,
        irnRowCount: workbook.irnRows.length
      });

      startTransition(() => {
        setRecon(reconcileData(workbook.fsnRows, workbook.irnRows));
      });
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to reconcile the uploaded workbook."
      );
    }
  }

  return (
    <main className="min-h-screen pb-12">
      <section className="border-b border-border">
        <div className="container py-12">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-5">
              <Badge className="w-fit border-blue-500 bg-blue-500 text-slate-950">
                IRN + FSN Verification
              </Badge>
              <div className="space-y-3">
                <h1 className="max-w-3xl font-serif text-4xl leading-tight tracking-tight text-slate-50 md:text-6xl">
                  Upload one workbook. Let the app split, group, and verify FSN against IRN.
                </h1>
                <p className="max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
                  Your Excel file can contain both `FSN` and `IRN` sheets. The app reads each
                  sheet, replaces the manual pivot work in code, and verifies whether each IRN has
                  matching FSN invoice, received, and rejected quantities.
                </p>
              </div>
            </div>

            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-slate-50">
                  <ScanSearch className="h-5 w-5 text-blue-400" />
                  Workbook to Reconciliation Flow
                </CardTitle>
                <CardDescription>
                  The Excel pivots are replaced by sheet-aware aggregation inside the app.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-slate-300">
                <p>1. Upload one workbook with `FSN` and `IRN` sheets</p>
                <p>2. Detect each source sheet automatically</p>
                <p>3. Use IRN number as the primary reconciliation key</p>
                <p>4. Compare IRN and FSN values side by side for quantities and invoice amount</p>
                <p>5. Review mismatches without manual pivot tables</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="container -mt-6 space-y-8">
        <UploadCard
          title="Workbook Input"
          description="Upload one Excel file containing both raw `FSN` and `IRN` sheets."
          state={uploadState}
          onFile={handleUpload}
        />

        {error ? (
          <Card className="border-pink-500">
            <CardContent className="flex items-center gap-3 p-6 text-pink-300">
              <AlertTriangle className="h-5 w-5" />
              <p>{error}</p>
            </CardContent>
          </Card>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="IRN Records" value={recon ? formatNumber(recon.summary.irnKeys) : "-"} />
          <MetricCard label="Matched IRNs" value={recon ? formatNumber(recon.summary.matchedKeys) : "-"} />
          <MetricCard label="Mismatches" value={recon ? formatNumber(recon.summary.mismatches) : "-"} />
          <MetricCard label="FSN Rows Loaded" value={formatNumber(uploadState.fsnRowCount)} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="text-slate-50">Reconciliation Summary</CardTitle>
              <CardDescription>
                Each IRN number is checked against the corresponding FSN quantities.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
              <SummaryStat label="IRN Keys" value={recon ? formatNumber(recon.summary.irnKeys) : "-"} />
              <SummaryStat label="Matched" value={recon ? formatNumber(recon.summary.matchedKeys) : "-"} />
              <SummaryStat label="Needs Review" value={recon ? formatNumber(recon.summary.mismatches) : "-"} />
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="text-slate-50">Mismatch Queue</CardTitle>
              <CardDescription>
                Focus only on the records that need manual attention.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {mismatches.slice(0, 6).map((row) => (
                <div
                  key={row.key}
                  className="rounded-2xl border border-border bg-muted p-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-50">{row.key}</p>
                    <StatusBadge status={row.status} />
                  </div>
                  <div className="grid gap-2 text-sm text-slate-300 md:grid-cols-2">
                    <p>Invoice: IRN {formatNumber(row.irn.invoiceQty)} | FSN {formatNumber(row.fsn.invoiceQty)}</p>
                    <p>Received: IRN {formatNumber(row.irn.receivedQty)} | FSN {formatNumber(row.fsn.receivedQty)}</p>
                    <p>Reject: IRN {formatNumber(row.irn.rejectedQty)} | FSN {formatNumber(row.fsn.rejectedQty)}</p>
                    <p>Amount: IRN {formatWholeNumber(row.irn.amount)} | FSN {formatWholeNumber(row.fsn.amount)}</p>
                    <p>Match rule: all compared IRN and FSN values must be equal for the same IRN number</p>
                  </div>
                </div>
              ))}
              {mismatches.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted p-6 text-sm text-muted-foreground">
                  Upload the workbook to generate the mismatch queue.
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="overflow-hidden">
          <CardHeader>
              <CardTitle className="text-slate-50">Detailed Reconciliation Table</CardTitle>
            <CardDescription>
              Each row compares IRN and FSN quantities side by side for the same IRN number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>IRN / Doc ID</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>IRN Date</TableHead>
                  <TableHead>IRN Invoice Qty</TableHead>
                  <TableHead>FSN Invoice Qty</TableHead>
                  <TableHead>Invoice Match</TableHead>
                  <TableHead>IRN Received Qty</TableHead>
                  <TableHead>FSN Received Qty</TableHead>
                  <TableHead>Received Match</TableHead>
                  <TableHead>IRN Reject Qty</TableHead>
                  <TableHead>FSN Reject Qty</TableHead>
                  <TableHead>Reject Match</TableHead>
                  <TableHead>IRN Invoice Amount</TableHead>
                  <TableHead>FSN Invoice Amount</TableHead>
                  <TableHead>Amount Match</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recon?.rows.slice(0, 100).map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="font-medium text-slate-50">{row.key}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>{row.irnDate ?? "-"}</TableCell>
                    <TableCell>{formatNumber(row.irn.invoiceQty)}</TableCell>
                    <TableCell>{formatNumber(row.fsn.invoiceQty)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={Math.abs(row.diff.invoiceQty) < 0.01 ? "success" : "warning"}
                      >
                        {Math.abs(row.diff.invoiceQty) < 0.01 ? "Match" : "Mismatch"}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatNumber(row.irn.receivedQty)}</TableCell>
                    <TableCell>{formatNumber(row.fsn.receivedQty)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={Math.abs(row.diff.receivedQty) < 0.01 ? "success" : "warning"}
                      >
                        {Math.abs(row.diff.receivedQty) < 0.01 ? "Match" : "Mismatch"}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatNumber(row.irn.rejectedQty)}</TableCell>
                    <TableCell>{formatNumber(row.fsn.rejectedQty)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={Math.abs(row.diff.rejectedQty) < 0.01 ? "success" : "warning"}
                      >
                        {Math.abs(row.diff.rejectedQty) < 0.01 ? "Match" : "Mismatch"}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatWholeNumber(row.irn.amount)}</TableCell>
                    <TableCell>{formatWholeNumber(row.fsn.amount)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={isRoundedAmountMatch(row.diff.amount) ? "success" : "warning"}
                      >
                        {isRoundedAmountMatch(row.diff.amount) ? "Match" : "Mismatch"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                {!recon ? (
                  <TableRow>
                    <TableCell colSpan={14} className="text-center text-muted-foreground">
                      Upload one workbook containing `FSN` and `IRN` sheets.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

      </section>

      {isPending ? (
        <div className="fixed bottom-4 right-4 rounded-full bg-violet-500 px-4 py-2 text-sm font-medium text-slate-950">
          Processing workbook...
        </div>
      ) : null}
    </main>
  );
}

function UploadCard({
  title,
  description,
  state,
  onFile
}: {
  title: string;
  description: string;
  state: UploadState;
  onFile: (file: File | null) => void;
}) {
  const inputId = useId();

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-50">
          <UploadCloud className="h-5 w-5 text-green-400" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            id={inputId}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          />
          <Button
            asChild
            className="rounded-2xl bg-green-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-green-400"
          >
            <label htmlFor={inputId} className="cursor-pointer">
              <UploadCloud className="h-4 w-4" />
              Choose Excel File
            </label>
          </Button>
          <p className="text-sm text-slate-400">Accepted formats: `.xlsx`, `.xls`</p>
        </div>
        <div className="rounded-3xl border border-border bg-muted p-4 text-sm text-slate-300">
          <p className="font-medium text-slate-50">
            {state.fileName ?? "No workbook uploaded yet"}
          </p>
          <p>Workbook sheets: {state.sheetNames.length > 0 ? state.sheetNames.join(", ") : "-"}</p>
          <p>FSN sheet: {state.fsnSheetName ?? "-"}</p>
          <p>IRN sheet: {state.irnSheetName ?? "-"}</p>
          <p>FSN rows loaded: {state.fsnRowCount}</p>
          <p>IRN rows loaded: {state.irnRowCount}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: ReconResult["rows"][number]["status"] }) {
  const isMatch = status === "match";

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]",
        isMatch
          ? "border-blue-500 bg-blue-500 text-slate-950"
          : "border-orange-500 bg-orange-500 text-slate-950"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          isMatch ? "bg-slate-950" : "bg-slate-950"
        )}
      />
      <span>{statusLabel(status)}</span>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="overflow-hidden">
      <CardContent className="relative flex items-center justify-between p-6">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-semibold text-slate-50">{value}</p>
        </div>
        <div className="rounded-2xl border border-violet-500 bg-violet-500 p-3 text-slate-950">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-border bg-muted p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-50">{value}</p>
    </div>
  );
}
