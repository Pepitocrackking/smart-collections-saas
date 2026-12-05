"use client";

import { useMemo, useState } from "react";
import {
  IMPORT_FIELDS,
  IMPORT_LIMITS,
  autoDetectMapping,
  hasDuplicateColumns,
  missingRequiredFields,
  type ColumnMapping,
  type ImportFieldKey,
  type ImportPreviewResponse,
  type ImportRowReport,
  type ImportRunResponse,
  type ImportValidationResponse,
} from "@smart-collections/shared";
import Link from "next/link";
import { Card, linkButton, linkButtonSecondary } from "@/components/ui/misc";

const MAX_MB = IMPORT_LIMITS.maxFileBytes / 1024 / 1024;

export function ImportWizard() {
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<ImportValidationResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<ImportRunResponse | null>(null);

  function reset() {
    setPreview(null);
    setMapping(null);
    setValidation(null);
    setFile(null);
    setDone(null);
    setError(null);
  }

  async function onFile(file: File | undefined) {
    setError(null);
    setDone(null);
    setPreview(null);
    setMapping(null);
    setValidation(null);
    setFile(null);
    if (!file) return;
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setError("Formato no soportado: sube un archivo .csv o .xlsx.");
      return;
    }
    if (file.size > IMPORT_LIMITS.maxFileBytes) {
      setError(`El archivo supera el tamaño máximo de ${MAX_MB} MB.`);
      return;
    }
    setLoading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/imports/preview", { method: "POST", body });
      const data = (await res.json()) as ImportPreviewResponse & { message?: string };
      if (!res.ok) {
        setError(data.message ?? "No se pudo leer el archivo.");
        return;
      }
      setFile(file);
      setPreview(data);
      setMapping(autoDetectMapping(data.headers));
    } catch {
      setError("No se pudo subir el archivo. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  const fieldLabels = useMemo(
    () => Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, f.label])) as Record<string, string>,
    [],
  );
  const missing = useMemo(() => (mapping ? missingRequiredFields(mapping) : []), [mapping]);
  const duplicated = mapping ? hasDuplicateColumns(mapping) : false;
  const ready = !!mapping && missing.length === 0 && !duplicated;

  function setField(key: ImportFieldKey, value: string) {
    setValidation(null);
    setMapping((m) => (m ? { ...m, [key]: value === "" ? null : Number(value) } : m));
  }

  async function onImport() {
    if (!file || !mapping || !ready) return;
    setError(null);
    setImporting(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("mapping", JSON.stringify(mapping));
      const res = await fetch("/api/imports/run", { method: "POST", body });
      const data = (await res.json()) as ImportRunResponse & { message?: string };
      if (!res.ok) setError(data.message ?? "No se pudo importar el archivo.");
      else setDone(data);
    } catch {
      setError("No se pudo importar el archivo. Inténtalo de nuevo.");
    } finally {
      setImporting(false);
    }
  }

  async function onValidate() {
    if (!file || !mapping || !ready) return;
    setError(null);
    setValidating(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("mapping", JSON.stringify(mapping));
      const res = await fetch("/api/imports/validate", { method: "POST", body });
      const data = (await res.json()) as ImportValidationResponse & { message?: string };
      if (!res.ok) setError(data.message ?? "No se pudo validar el archivo.");
      else setValidation(data);
    } catch {
      setError("No se pudo validar el archivo. Inténtalo de nuevo.");
    } finally {
      setValidating(false);
    }
  }

  if (done) return <RunResult result={done} fieldLabels={fieldLabels} onReset={reset} />;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <label htmlFor="import-file" className="text-sm font-medium text-slate-700">
          Archivo (.csv o .xlsx, máx. {MAX_MB} MB y {IMPORT_LIMITS.maxRows.toLocaleString("es")}{" "}
          filas)
        </label>
        <input
          id="import-file"
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => void onFile(e.target.files?.[0])}
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-indigo-700"
        />
        {loading && <p className="mt-3 text-sm text-slate-600">Leyendo archivo…</p>}
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}
      </Card>

      {preview && mapping && (
        <>
          <Card>
            <h2 className="font-semibold">Asigna las columnas</h2>
            <p className="mt-1 text-sm text-slate-600">
              Detectamos {preview.totalRows.toLocaleString("es")} filas en{" "}
              <strong>{preview.fileName}</strong>. Revisa que cada dato apunte a la columna
              correcta.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELDS.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <label htmlFor={`map-${f.key}`} className="text-sm font-medium text-slate-700">
                    {f.label}
                    {f.required && <span className="text-red-600"> *</span>}
                  </label>
                  <select
                    id={`map-${f.key}`}
                    value={mapping[f.key] ?? ""}
                    onChange={(e) => setField(f.key, e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                  >
                    <option value="">{f.required ? "— Selecciona —" : "— No importar —"}</option>
                    {preview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            {missing.length > 0 && (
              <p role="alert" className="mt-4 text-sm text-amber-700">
                Falta asignar:{" "}
                {missing.map((k) => IMPORT_FIELDS.find((f) => f.key === k)!.label).join(", ")}.
              </p>
            )}
            {duplicated && (
              <p role="alert" className="mt-2 text-sm text-amber-700">
                Una misma columna está asignada a más de un dato.
              </p>
            )}
          </Card>

          <Card className="overflow-x-auto">
            <h2 className="font-semibold">Vista previa</h2>
            <p className="mt-1 text-sm text-slate-600">
              Primeras {preview.sampleRows.length} de {preview.totalRows.toLocaleString("es")}{" "}
              filas. Las columnas asignadas se resaltan.
            </p>
            <PreviewTable preview={preview} mapping={mapping} />
          </Card>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!ready || validating}
              onClick={() => void onValidate()}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {validating ? "Validando…" : "Validar datos"}
            </button>
            {ready ? (
              <span className="text-sm text-emerald-700">Mapeo completo.</span>
            ) : (
              <span className="text-sm text-slate-500">Completa el mapeo para continuar.</span>
            )}
          </div>

          {validation && (
            <>
              <ValidationResult result={validation} fieldLabels={fieldLabels} />
              {validation.summary.valid > 0 ? (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void onImport()}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {importing
                      ? "Importando…"
                      : `Importar ${validation.summary.valid.toLocaleString("es")} facturas`}
                  </button>
                  <span className="text-sm text-slate-500">
                    Se importa todo o nada: si algo falla, no se guarda ninguna fila.
                  </span>
                </div>
              ) : (
                <p className="text-sm text-amber-700">
                  No hay filas válidas para importar. Corrige el archivo y vuelve a subirlo.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function PreviewTable({
  preview,
  mapping,
}: {
  preview: ImportPreviewResponse;
  mapping: ColumnMapping;
}) {
  const mappedLabel = new Map<number, string>();
  for (const f of IMPORT_FIELDS) {
    const col = mapping[f.key];
    if (col !== null) mappedLabel.set(col, f.label);
  }
  return (
    <table className="mt-3 w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200">
          {preview.headers.map((h, i) => (
            <th
              key={i}
              className={`whitespace-nowrap px-3 py-2 font-medium ${mappedLabel.has(i) ? "bg-indigo-50 text-indigo-800" : "text-slate-500"}`}
            >
              {h}
              {mappedLabel.has(i) && (
                <span className="block text-xs font-normal">→ {mappedLabel.get(i)}</span>
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {preview.sampleRows.map((row, r) => (
          <tr key={r} className="border-b border-slate-100">
            {row.map((cell, c) => (
              <td
                key={c}
                className={`whitespace-nowrap px-3 py-2 ${mappedLabel.has(c) ? "bg-indigo-50/40" : "text-slate-500"}`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const STATUS_TEXT: Record<ImportRowReport["status"], string> = {
  valid: "Válida",
  error: "Con errores",
  duplicate_in_file: "Duplicada en el archivo",
  already_exists: "Ya existe (se omite)",
};

function ValidationResult({
  result,
  fieldLabels,
}: {
  result: ImportValidationResponse;
  fieldLabels: Record<string, string>;
}) {
  const { summary, issues } = result;
  const stats = [
    { label: "Listas para importar", value: summary.valid, cls: "text-emerald-700" },
    { label: "Con errores", value: summary.errors, cls: "text-red-700" },
    { label: "Duplicadas en el archivo", value: summary.duplicatesInFile, cls: "text-amber-700" },
    { label: "Ya existen", value: summary.alreadyExist, cls: "text-amber-700" },
  ];
  return (
    <Card data-testid="validation-result">
      <h2 className="font-semibold">Resultado de la validación</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dd className={`text-2xl font-bold ${s.cls}`}>{s.value.toLocaleString("es")}</dd>
            <dt className="text-xs text-slate-600">{s.label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-slate-600">
        {summary.total.toLocaleString("es")} filas leídas. Las filas con errores, duplicadas o ya
        existentes no se importarán; puedes corregir el archivo y volver a subirlo.
      </p>
      <IssuesTable issues={issues} fieldLabels={fieldLabels} />
    </Card>
  );
}

function IssuesTable({
  issues,
  fieldLabels,
}: {
  issues: ImportRowReport[];
  fieldLabels: Record<string, string>;
}) {
  if (issues.length === 0) return null;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="px-3 py-2 font-medium">Fila</th>
            <th className="px-3 py-2 font-medium">Factura</th>
            <th className="px-3 py-2 font-medium">Deudor</th>
            <th className="px-3 py-2 font-medium">Problema</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((i) => (
            <tr key={i.row} className="border-b border-slate-100 align-top">
              <td className="px-3 py-2">{i.row}</td>
              <td className="px-3 py-2">{i.invoice_number || "—"}</td>
              <td className="px-3 py-2">{i.debtor_name || "—"}</td>
              <td className="px-3 py-2">
                <span className="font-medium">{STATUS_TEXT[i.status]}</span>
                {i.status === "duplicate_in_file" && ` (igual que la fila ${i.duplicate_of_row})`}
                {i.errors?.map((e) => (
                  <span key={e.field} className="block text-red-700">
                    {fieldLabels[e.field] ?? e.field}: {e.message}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RunResult({
  result,
  fieldLabels,
  onReset,
}: {
  result: ImportRunResponse;
  fieldLabels: Record<string, string>;
  onReset: () => void;
}) {
  const { created, skipped, issues } = result;
  const omitted = skipped.errors + skipped.duplicatesInFile + skipped.alreadyExist;
  return (
    <Card data-testid="run-result">
      <h2 className="text-lg font-semibold text-emerald-700">Importación completada</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: "Facturas creadas", value: created.invoices, cls: "text-emerald-700" },
          { label: "Deudores nuevos", value: created.debtorsCreated, cls: "text-slate-800" },
          { label: "Deudores reutilizados", value: created.debtorsReused, cls: "text-slate-800" },
          {
            label: "Filas omitidas",
            value: omitted,
            cls: omitted ? "text-amber-700" : "text-slate-800",
          },
        ].map((s) => (
          <div key={s.label}>
            <dd className={`text-2xl font-bold ${s.cls}`}>{s.value.toLocaleString("es")}</dd>
            <dt className="text-xs text-slate-600">{s.label}</dt>
          </div>
        ))}
      </dl>
      {omitted > 0 && (
        <p className="mt-3 text-sm text-slate-600">
          Omitidas: {skipped.errors} con errores, {skipped.duplicatesInFile} duplicadas en el
          archivo y {skipped.alreadyExist} que ya existían.
        </p>
      )}
      <IssuesTable issues={issues} fieldLabels={fieldLabels} />
      <div className="mt-5 flex gap-3">
        <Link href="/dashboard/facturas" className={linkButton}>
          Ver facturas
        </Link>
        <button type="button" onClick={onReset} className={linkButtonSecondary}>
          Importar otro archivo
        </button>
      </div>
    </Card>
  );
}
