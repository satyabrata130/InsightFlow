import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');

export function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  }
}

export function resolveSafeUploadPath(relativePath: string): string {
  ensureUploadsDir();
  const resolved = path.resolve(UPLOADS_ROOT, relativePath);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid file storage path.');
  }
  return resolved;
}

export type CellValue = string | number | boolean | null;
export type DataRow = Record<string, CellValue>;

export interface ParsedDataset {
  columns: string[];
  rows: DataRow[];
}

export interface ColumnProfile {
  name: string;
  dataType: 'numeric' | 'categorical' | 'datetime' | 'boolean';
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  stats: {
    mean?: number;
    median?: number;
    stdDev?: number;
    min?: number;
    max?: number;
    q1?: number;
    q3?: number;
    iqr?: number;
    outlierCount?: number;
    histogram?: { bin: string; count: number }[];
    topValues?: { value: string; count: number }[];
  };
}

export interface CorrelationResult {
  columns: string[];
  matrix: number[][];
  strongPairs: { colA: string; colB: string; r: number }[];
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  duplicateCount: number;
  missingCellCount: number;
  qualityScore: number;
  columns: ColumnProfile[];
  correlations: CorrelationResult;
}

export function parseCsvOrXlsxBuffer(buffer: Buffer, ext: string): ParsedDataset {
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    raw: false,
    cellDates: false,
  });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Uploaded file contains no readable sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
  });

  if (!rawObjects.length) {
    throw new Error('Uploaded dataset contains zero data rows.');
  }

  const columns = Array.from(
    new Set(rawObjects.flatMap((row) => Object.keys(row).map((k) => k.trim())))
  ).filter((c) => c.length > 0 && c !== '__EMPTY');

  if (!columns.length) {
    throw new Error('No valid column headers detected.');
  }

  const rows: DataRow[] = rawObjects.map((raw) => {
    const clean: DataRow = {};
    for (const col of columns) {
      const val = raw[col];
      if (val === undefined || val === null || String(val).trim() === '') {
        clean[col] = null;
      } else if (typeof val === 'number' && !Number.isNaN(val)) {
        clean[col] = val;
      } else if (typeof val === 'boolean') {
        clean[col] = val;
      } else {
        const s = String(val).trim();
        const num = Number(s);
        if (s !== '' && !Number.isNaN(num) && /^-?\d+(\.\d+)?$/.test(s)) {
          clean[col] = num;
        } else {
          clean[col] = s;
        }
      }
    }
    return clean;
  });

  return { columns, rows };
}

export function loadDatasetFromStorage(relativePath: string): ParsedDataset {
  const fullPath = resolveSafeUploadPath(relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Dataset file not found in storage.');
  }
  const buffer = fs.readFileSync(fullPath);
  const ext = path.extname(fullPath).toLowerCase();
  return parseCsvOrXlsxBuffer(buffer, ext);
}

export function saveRowsAsCsv(relativePath: string, columns: string[], rows: DataRow[]): number {
  const fullPath = resolveSafeUploadPath(relativePath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const escapeCell = (val: CellValue): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    columns.map(escapeCell).join(','),
    ...rows.map((r) => columns.map((c) => escapeCell(r[c] ?? null)).join(',')),
  ];
  const content = lines.join('\n');
  fs.writeFileSync(fullPath, content, 'utf8');
  return Buffer.byteLength(content, 'utf8');
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function inferColumnType(values: CellValue[]): 'numeric' | 'categorical' | 'datetime' | 'boolean' {
  const nonNull = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (nonNull.length === 0) return 'categorical';

  let numericCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const v of nonNull) {
    if (typeof v === 'boolean' || v === 'true' || v === 'false') {
      boolCount++;
      continue;
    }
    if (typeof v === 'number' && !Number.isNaN(v)) {
      numericCount++;
      continue;
    }
    const s = String(v).trim();
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      numericCount++;
      continue;
    }
    if (/^\d{4}-\d{2}(-\d{2})?/.test(s) && !Number.isNaN(Date.parse(s))) {
      dateCount++;
    }
  }

  const ratio = (n: number) => n / nonNull.length;
  if (ratio(boolCount) >= 0.9) return 'boolean';
  if (ratio(numericCount) >= 0.85) return 'numeric';
  if (ratio(dateCount) >= 0.85) return 'datetime';
  return 'categorical';
}

export function profileDataset(columns: string[], rows: DataRow[]): DatasetProfile {
  const rowCount = rows.length;
  const columnCount = columns.length;

  // Duplicate count
  const seen = new Set<string>();
  let duplicateCount = 0;
  for (const row of rows) {
    const key = columns.map((c) => String(row[c] ?? '')).join('\u0001');
    if (seen.has(key)) {
      duplicateCount++;
    } else {
      seen.add(key);
    }
  }

  let missingCellCount = 0;
  let totalOutliers = 0;
  const numericColValues: Record<string, (number | null)[]> = {};

  const columnProfiles: ColumnProfile[] = columns.map((col) => {
    const rawVals = rows.map((r) => r[col] ?? null);
    const nonNull = rawVals.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    const missingCount = rowCount - nonNull.length;
    missingCellCount += missingCount;
    const uniqueCount = new Set(nonNull.map((v) => String(v))).size;
    const dataType = inferColumnType(rawVals);

    if (dataType === 'numeric') {
      const nums: number[] = [];
      const aligned: (number | null)[] = rawVals.map((v) => {
        if (v === null || v === undefined || String(v).trim() === '') return null;
        const n = Number(v);
        if (Number.isNaN(n)) return null;
        nums.push(n);
        return n;
      });
      numericColValues[col] = aligned;

      if (nums.length === 0) {
        return {
          name: col,
          dataType,
          missingCount,
          missingPct: rowCount ? Number(((missingCount / rowCount) * 100).toFixed(2)) : 0,
          uniqueCount,
          stats: {},
        };
      }

      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / nums.length;
      const variance = nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / nums.length;
      const stdDev = Math.sqrt(variance);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const q1 = quantile(sorted, 0.25);
      const median = quantile(sorted, 0.5);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      const outlierCount = nums.filter((n) => n < lowerFence || n > upperFence).length;
      totalOutliers += outlierCount;

      // Build 8-bin histogram
      const bins = 8;
      const span = max - min || 1;
      const step = span / bins;
      const histogram = Array.from({ length: bins }, (_, idx) => {
        const lo = min + idx * step;
        const hi = idx === bins - 1 ? max + 1e-9 : min + (idx + 1) * step;
        const count = nums.filter((n) => n >= lo && n < hi).length;
        return {
          bin: `${lo.toFixed(1)}–${(min + (idx + 1) * step).toFixed(1)}`,
          count,
        };
      });

      return {
        name: col,
        dataType,
        missingCount,
        missingPct: rowCount ? Number(((missingCount / rowCount) * 100).toFixed(2)) : 0,
        uniqueCount,
        stats: {
          mean: Number(mean.toFixed(4)),
          median: Number(median.toFixed(4)),
          stdDev: Number(stdDev.toFixed(4)),
          min: Number(min.toFixed(4)),
          max: Number(max.toFixed(4)),
          q1: Number(q1.toFixed(4)),
          q3: Number(q3.toFixed(4)),
          iqr: Number(iqr.toFixed(4)),
          outlierCount,
          histogram,
        },
      };
    } else {
      const freq = new Map<string, number>();
      for (const v of nonNull) {
        const k = String(v);
        freq.set(k, (freq.get(k) || 0) + 1);
      }
      const topValues = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([value, count]) => ({ value, count }));

      return {
        name: col,
        dataType,
        missingCount,
        missingPct: rowCount ? Number(((missingCount / rowCount) * 100).toFixed(2)) : 0,
        uniqueCount,
        stats: { topValues },
      };
    }
  });

  // Correlation matrix across numeric columns
  const numericNames = Object.keys(numericColValues).slice(0, 12);
  const matrix: number[][] = [];
  const strongPairs: { colA: string; colB: string; r: number }[] = [];

  for (let i = 0; i < numericNames.length; i++) {
    const rowArr: number[] = [];
    for (let j = 0; j < numericNames.length; j++) {
      if (i === j) {
        rowArr.push(1);
        continue;
      }
      const aVals = numericColValues[numericNames[i]];
      const bVals = numericColValues[numericNames[j]];
      const pairs: [number, number][] = [];
      for (let k = 0; k < aVals.length; k++) {
        if (aVals[k] !== null && bVals[k] !== null) {
          pairs.push([aVals[k] as number, bVals[k] as number]);
        }
      }
      let r = 0;
      if (pairs.length >= 3) {
        const meanA = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
        const meanB = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
        let num = 0;
        let denA = 0;
        let denB = 0;
        for (const [x, y] of pairs) {
          const dx = x - meanA;
          const dy = y - meanB;
          num += dx * dy;
          denA += dx * dx;
          denB += dy * dy;
        }
        const denom = Math.sqrt(denA * denB);
        r = denom > 0 ? Number((num / denom).toFixed(4)) : 0;
      }
      rowArr.push(r);
      if (j > i && Math.abs(r) >= 0.45) {
        strongPairs.push({ colA: numericNames[i], colB: numericNames[j], r });
      }
    }
    matrix.push(rowArr);
  }

  strongPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const totalCells = Math.max(1, rowCount * columnCount);
  const completenessPenalty = (missingCellCount / totalCells) * 55;
  const duplicatePenalty = rowCount ? (duplicateCount / rowCount) * 25 : 0;
  const outlierPenalty = Math.min(15, (totalOutliers / totalCells) * 40);
  const qualityScore = Number(
    Math.max(10, Math.min(100, 100 - completenessPenalty - duplicatePenalty - outlierPenalty)).toFixed(1)
  );

  return {
    rowCount,
    columnCount,
    duplicateCount,
    missingCellCount,
    qualityScore,
    columns: columnProfiles,
    correlations: {
      columns: numericNames,
      matrix,
      strongPairs: strongPairs.slice(0, 10),
    },
  };
}

export interface CleaningAction {
  operationType:
    | 'remove_duplicates'
    | 'fill_missing_mean'
    | 'fill_missing_median'
    | 'fill_missing_mode'
    | 'drop_missing_rows'
    | 'drop_columns'
    | 'rename_column'
    | 'cast_column_type'
    | 'filter_rows'
    | 'handle_outliers_clip'
    | 'handle_outliers_remove';
  column?: string;
  columns?: string[];
  newName?: string;
  targetType?: 'numeric' | 'categorical';
  operator?: 'equals' | 'not_equals' | 'gt' | 'lt' | 'contains';
  value?: string;
}

export function applyCleaningOperation(
  columns: string[],
  rows: DataRow[],
  action: CleaningAction
): { columns: string[]; rows: DataRow[]; rowsAffected: number; summary: string } {
  let nextColumns = [...columns];
  let nextRows = rows.map((r) => ({ ...r }));
  let rowsAffected = 0;
  let summary = '';

  const profile = profileDataset(columns, rows);

  switch (action.operationType) {
    case 'remove_duplicates': {
      const seen = new Set<string>();
      const deduped: DataRow[] = [];
      for (const r of nextRows) {
        const key = nextColumns.map((c) => String(r[c] ?? '')).join('\u0001');
        if (seen.has(key)) {
          rowsAffected++;
        } else {
          seen.add(key);
          deduped.push(r);
        }
      }
      nextRows = deduped;
      summary = `Removed ${rowsAffected} duplicate row(s).`;
      break;
    }

    case 'fill_missing_mean':
    case 'fill_missing_median': {
      const targetCols = action.column
        ? [action.column]
        : profile.columns.filter((c) => c.dataType === 'numeric' && c.missingCount > 0).map((c) => c.name);

      for (const colName of targetCols) {
        const colProf = profile.columns.find((c) => c.name === colName);
        if (!colProf || colProf.dataType !== 'numeric') continue;
        const fillVal =
          action.operationType === 'fill_missing_mean'
            ? colProf.stats.mean
            : colProf.stats.median;
        if (fillVal === undefined) continue;
        const rounded = Number(fillVal.toFixed(2));
        for (const r of nextRows) {
          if (r[colName] === null || r[colName] === undefined || String(r[colName]).trim() === '') {
            r[colName] = rounded;
            rowsAffected++;
          }
        }
      }
      summary = `Imputed ${rowsAffected} missing numeric value(s) using ${
        action.operationType === 'fill_missing_mean' ? 'column mean' : 'column median'
      }.`;
      break;
    }

    case 'fill_missing_mode': {
      const targetCols = action.column
        ? [action.column]
        : profile.columns.filter((c) => c.missingCount > 0).map((c) => c.name);

      for (const colName of targetCols) {
        const freq = new Map<string, number>();
        for (const r of nextRows) {
          const val = r[colName];
          if (val !== null && val !== undefined && String(val).trim() !== '') {
            const k = String(val);
            freq.set(k, (freq.get(k) || 0) + 1);
          }
        }
        const top = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0];
        if (!top) continue;
        const modeVal = /^\d+(\.\d+)?$/.test(top[0]) ? Number(top[0]) : top[0];
        for (const r of nextRows) {
          if (r[colName] === null || r[colName] === undefined || String(r[colName]).trim() === '') {
            r[colName] = modeVal;
            rowsAffected++;
          }
        }
      }
      summary = `Imputed ${rowsAffected} missing cell(s) using column mode.`;
      break;
    }

    case 'drop_missing_rows': {
      const targetCols = action.column ? [action.column] : nextColumns;
      const kept: DataRow[] = [];
      for (const r of nextRows) {
        const hasMissing = targetCols.some(
          (c) => r[c] === null || r[c] === undefined || String(r[c]).trim() === ''
        );
        if (hasMissing) {
          rowsAffected++;
        } else {
          kept.push(r);
        }
      }
      nextRows = kept;
      summary = `Removed ${rowsAffected} row(s) containing missing values.`;
      break;
    }

    case 'drop_columns': {
      const toDrop = new Set(action.columns || (action.column ? [action.column] : []));
      if (toDrop.size === 0 || toDrop.size >= nextColumns.length) {
        throw new Error('Cannot drop all columns from dataset.');
      }
      nextColumns = nextColumns.filter((c) => !toDrop.has(c));
      nextRows = nextRows.map((r) => {
        const copy: DataRow = {};
        for (const c of nextColumns) copy[c] = r[c] ?? null;
        return copy;
      });
      rowsAffected = nextRows.length;
      summary = `Removed column(s): ${Array.from(toDrop).join(', ')}.`;
      break;
    }

    case 'rename_column': {
      const oldName = action.column;
      const newName = action.newName?.trim();
      if (!oldName || !newName || !nextColumns.includes(oldName)) {
        throw new Error('Valid source column and new column name are required.');
      }
      if (nextColumns.includes(newName)) {
        throw new Error(`Column "${newName}" already exists.`);
      }
      nextColumns = nextColumns.map((c) => (c === oldName ? newName : c));
      nextRows = nextRows.map((r) => {
        const copy: DataRow = {};
        for (const c of nextColumns) {
          copy[c] = c === newName ? (r[oldName] ?? null) : (r[c] ?? null);
        }
        return copy;
      });
      rowsAffected = nextRows.length;
      summary = `Renamed column "${oldName}" to "${newName}".`;
      break;
    }

    case 'cast_column_type': {
      const colName = action.column;
      if (!colName || !nextColumns.includes(colName)) {
        throw new Error('Select a valid column to convert.');
      }
      for (const r of nextRows) {
        const val = r[colName];
        if (val === null || val === undefined) continue;
        if (action.targetType === 'numeric') {
          const parsed = Number(String(val).replace(/[^0-9.-]/g, ''));
          if (!Number.isNaN(parsed) && String(val).trim() !== '') {
            r[colName] = parsed;
            rowsAffected++;
          } else {
            r[colName] = null;
          }
        } else {
          r[colName] = String(val);
          rowsAffected++;
        }
      }
      summary = `Converted column "${colName}" to ${action.targetType}.`;
      break;
    }

    case 'filter_rows': {
      const colName = action.column;
      const op = action.operator || 'equals';
      const val = action.value ?? '';
      if (!colName || !nextColumns.includes(colName)) {
        throw new Error('Select a valid column to filter.');
      }
      const kept: DataRow[] = [];
      for (const r of nextRows) {
        const cell = r[colName];
        let match = false;
        if (op === 'equals') match = String(cell ?? '') === val;
        else if (op === 'not_equals') match = String(cell ?? '') !== val;
        else if (op === 'contains') match = String(cell ?? '').toLowerCase().includes(val.toLowerCase());
        else if (op === 'gt') match = cell !== null && Number(cell) > Number(val);
        else if (op === 'lt') match = cell !== null && Number(cell) < Number(val);

        if (match) {
          kept.push(r);
        } else {
          rowsAffected++;
        }
      }
      if (kept.length === 0) {
        throw new Error('Filter condition matched zero rows; operation aborted.');
      }
      nextRows = kept;
      summary = `Filtered "${colName}" (${op} "${val}"), removing ${rowsAffected} non-matching row(s).`;
      break;
    }

    case 'handle_outliers_clip':
    case 'handle_outliers_remove': {
      const colName = action.column;
      const colProf = profile.columns.find((c) => c.name === colName && c.dataType === 'numeric');
      if (!colProf || colProf.stats.q1 === undefined || colProf.stats.q3 === undefined || colProf.stats.iqr === undefined) {
        throw new Error('Select a numeric column with valid quartiles for outlier handling.');
      }
      const lower = colProf.stats.q1 - 1.5 * colProf.stats.iqr;
      const upper = colProf.stats.q3 + 1.5 * colProf.stats.iqr;

      if (action.operationType === 'handle_outliers_clip') {
        for (const r of nextRows) {
          const v = r[colProf.name];
          if (typeof v === 'number') {
            if (v < lower) {
              r[colProf.name] = Number(lower.toFixed(2));
              rowsAffected++;
            } else if (v > upper) {
              r[colProf.name] = Number(upper.toFixed(2));
              rowsAffected++;
            }
          }
        }
        summary = `Winsorized ${rowsAffected} outlier value(s) in "${colProf.name}" to IQR bounds [${lower.toFixed(2)}, ${upper.toFixed(2)}].`;
      } else {
        const kept: DataRow[] = [];
        for (const r of nextRows) {
          const v = r[colProf.name];
          if (typeof v === 'number' && (v < lower || v > upper)) {
            rowsAffected++;
          } else {
            kept.push(r);
          }
        }
        nextRows = kept;
        summary = `Removed ${rowsAffected} outlier row(s) in "${colProf.name}" outside [${lower.toFixed(2)}, ${upper.toFixed(2)}].`;
      }
      break;
    }
  }

  return { columns: nextColumns, rows: nextRows, rowsAffected, summary };
}

export interface AnalyticalQuerySpec {
  operation:
    | 'top_n'
    | 'bottom_n'
    | 'group_aggregate'
    | 'summary_stats'
    | 'correlation'
    | 'outlier_check'
    | 'filter_count';
  targetColumn?: string;
  groupByColumn?: string;
  metric?: 'sum' | 'avg' | 'count' | 'min' | 'max';
  filterColumn?: string;
  filterValue?: string;
  limit?: number;
  chartType?: 'bar' | 'line' | 'pie' | 'scatter' | 'none';
}

export function executeAnalyticalQuery(
  columns: string[],
  rows: DataRow[],
  profile: DatasetProfile,
  spec: AnalyticalQuerySpec
): {
  summaryData: Record<string, unknown>;
  chartSpec: {
    chartType: string;
    title: string;
    xAxisLabel: string;
    yAxisLabel: string;
    labels: string[];
    values: number[];
    scatterPoints?: [number, number][];
  } | null;
} {
  const limit = Math.min(15, Math.max(1, spec.limit || 5));
  const numericCols = profile.columns.filter((c) => c.dataType === 'numeric').map((c) => c.name);
  const catCols = profile.columns.filter((c) => c.dataType === 'categorical').map((c) => c.name);

  let workingRows = rows;
  if (spec.filterColumn && columns.includes(spec.filterColumn) && spec.filterValue !== undefined) {
    workingRows = rows.filter(
      (r) => String(r[spec.filterColumn!] ?? '').toLowerCase() === String(spec.filterValue).toLowerCase()
    );
  }

  if (spec.operation === 'group_aggregate' || spec.operation === 'top_n' || spec.operation === 'bottom_n') {
    const groupCol =
      spec.groupByColumn && columns.includes(spec.groupByColumn)
        ? spec.groupByColumn
        : catCols[0] || columns[0];
    const targetCol =
      spec.targetColumn && numericCols.includes(spec.targetColumn)
        ? spec.targetColumn
        : numericCols[0];
    const metric = spec.metric || (targetCol ? 'avg' : 'count');

    const groups = new Map<string, number[]>();
    for (const r of workingRows) {
      const key = String(r[groupCol] ?? 'Missing');
      if (!groups.has(key)) groups.set(key, []);
      if (targetCol && typeof r[targetCol] === 'number') {
        groups.get(key)!.push(r[targetCol] as number);
      } else if (!targetCol) {
        groups.get(key)!.push(1);
      }
    }

    const aggregated = Array.from(groups.entries()).map(([label, vals]) => {
      let value = 0;
      if (metric === 'count' || !targetCol) {
        value = vals.length;
      } else if (vals.length > 0) {
        if (metric === 'sum') value = vals.reduce((a, b) => a + b, 0);
        else if (metric === 'avg') value = vals.reduce((a, b) => a + b, 0) / vals.length;
        else if (metric === 'min') value = Math.min(...vals);
        else if (metric === 'max') value = Math.max(...vals);
      }
      return { label, value: Number(value.toFixed(2)), count: vals.length };
    });

    aggregated.sort((a, b) =>
      spec.operation === 'bottom_n' ? a.value - b.value : b.value - a.value
    );
    const sliced = aggregated.slice(0, limit);

    return {
      summaryData: {
        operation: spec.operation,
        groupByColumn: groupCol,
        targetColumn: targetCol || 'Record Count',
        metric,
        rowCountEvaluated: workingRows.length,
        results: sliced,
      },
      chartSpec: {
        chartType: spec.chartType && spec.chartType !== 'none' ? spec.chartType : 'bar',
        title: `${metric.toUpperCase()} of ${targetCol || 'Records'} by ${groupCol}`,
        xAxisLabel: groupCol,
        yAxisLabel: targetCol ? `${metric}(${targetCol})` : 'Count',
        labels: sliced.map((s) => s.label),
        values: sliced.map((s) => s.value),
      },
    };
  }

  if (spec.operation === 'correlation') {
    const colA =
      spec.targetColumn && numericCols.includes(spec.targetColumn)
        ? spec.targetColumn
        : numericCols[0];
    const colB =
      spec.groupByColumn && numericCols.includes(spec.groupByColumn) && spec.groupByColumn !== colA
        ? spec.groupByColumn
        : numericCols.find((c) => c !== colA) || colA;

    const scatterPoints: [number, number][] = [];
    for (const r of workingRows) {
      if (typeof r[colA] === 'number' && typeof r[colB] === 'number') {
        scatterPoints.push([r[colA] as number, r[colB] as number]);
      }
    }

    const idxA = profile.correlations.columns.indexOf(colA);
    const idxB = profile.correlations.columns.indexOf(colB);
    const rVal =
      idxA >= 0 && idxB >= 0 ? profile.correlations.matrix[idxA][idxB] : 0;

    return {
      summaryData: {
        operation: 'correlation',
        columnA: colA,
        columnB: colB,
        pearsonR: rVal,
        sampleSize: scatterPoints.length,
        topStrongCorrelations: profile.correlations.strongPairs.slice(0, 5),
      },
      chartSpec:
        colA && colB
          ? {
              chartType: 'scatter',
              title: `${colA} vs ${colB} (r = ${rVal})`,
              xAxisLabel: colA,
              yAxisLabel: colB,
              labels: [],
              values: [],
              scatterPoints: scatterPoints.slice(0, 150),
            }
          : null,
    };
  }

  if (spec.operation === 'outlier_check') {
    const outlierCols = profile.columns
      .filter((c) => c.dataType === 'numeric' && (c.stats.outlierCount || 0) > 0)
      .map((c) => ({
        column: c.name,
        outlierCount: c.stats.outlierCount,
        q1: c.stats.q1,
        q3: c.stats.q3,
        min: c.stats.min,
        max: c.stats.max,
      }));

    return {
      summaryData: {
        operation: 'outlier_check',
        totalRows: rows.length,
        columnsWithOutliers: outlierCols,
      },
      chartSpec:
        outlierCols.length > 0
          ? {
              chartType: 'bar',
              title: 'Outlier Count by Numeric Column (IQR 1.5x)',
              xAxisLabel: 'Column',
              yAxisLabel: 'Outliers',
              labels: outlierCols.map((o) => o.column),
              values: outlierCols.map((o) => o.outlierCount || 0),
            }
          : null,
    };
  }

  if (spec.operation === 'filter_count') {
    return {
      summaryData: {
        operation: 'filter_count',
        filterColumn: spec.filterColumn,
        filterValue: spec.filterValue,
        matchingRows: workingRows.length,
        totalRows: rows.length,
        percentage: rows.length ? Number(((workingRows.length / rows.length) * 100).toFixed(2)) : 0,
      },
      chartSpec: null,
    };
  }

  // Default: summary_stats
  return {
    summaryData: {
      operation: 'summary_stats',
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      duplicateCount: profile.duplicateCount,
      missingCellCount: profile.missingCellCount,
      qualityScore: profile.qualityScore,
      strongCorrelations: profile.correlations.strongPairs.slice(0, 5),
      columnSummaries: profile.columns.map((c) => ({
        name: c.name,
        type: c.dataType,
        missing: c.missingCount,
        unique: c.uniqueCount,
        mean: c.stats.mean,
        median: c.stats.median,
        min: c.stats.min,
        max: c.stats.max,
        topValues: c.stats.topValues?.slice(0, 3),
      })),
    },
    chartSpec: null,
  };
}
