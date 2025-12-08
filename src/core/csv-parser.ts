import Papa from 'papaparse';
import type { CSVParseOptions, CSVParseResult } from './types';

/**
 * Default CSV parsing options
 */
const DEFAULT_OPTIONS: CSVParseOptions = {
  header: true,
  skipEmptyLines: true,
};

/**
 * Parse a CSV file and return structured data
 *
 * @param file - File object or string content to parse
 * @param options - Parsing options
 * @returns Promise resolving to parsed CSV data
 */
export function parseCSV(
  file: File | string,
  options: CSVParseOptions = {}
): Promise<CSVParseResult> {
  const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: mergedOptions.header,
      skipEmptyLines: mergedOptions.skipEmptyLines,
      delimiter: mergedOptions.delimiter,
      complete: (results: Papa.ParseResult<Record<string, unknown>>) => {
        const columns =
          results.meta.fields?.filter((f: string) => !f.startsWith('__')) || [];

        // Add row index to each row for tracking
        const data = results.data.map((row: Record<string, unknown>, idx: number) => ({
          ...row,
          __rowIndex: idx,
        }));

        resolve({
          data,
          columns,
          errors: results.errors.map((e: Papa.ParseError) => ({
            type: e.type,
            code: e.code,
            message: e.message,
            row: e.row,
          })),
        });
      },
      error: (error: Error) => {
        reject(error);
      },
    });
  });
}

/**
 * Convert data array back to CSV string
 *
 * @param data - Array of objects to convert
 * @param columns - Column names to include (in order)
 * @returns CSV string
 */
export function toCSV(
  data: Record<string, unknown>[],
  columns?: string[]
): string {
  // Filter out internal columns
  const cleanData = data.map((row) => {
    const clean: Record<string, unknown> = {};
    const keys = columns || Object.keys(row);
    keys.forEach((key) => {
      if (!key.startsWith('__')) {
        clean[key] = row[key];
      }
    });
    return clean;
  });

  return Papa.unparse(cleanData, {
    columns: columns?.filter((c) => !c.startsWith('__')),
  });
}

/**
 * Create a downloadable CSV file from data
 *
 * @param data - Array of objects to convert
 * @param filename - Name for the downloaded file
 * @param columns - Column names to include (in order)
 */
export function downloadCSV(
  data: Record<string, unknown>[],
  filename: string,
  columns?: string[]
): void {
  const csv = toCSV(data, columns);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();

  URL.revokeObjectURL(url);
}

/**
 * Get sample rows from parsed data for AI mapping
 *
 * @param data - Parsed CSV data
 * @param count - Number of sample rows (default: 5)
 * @returns Sample rows without internal fields
 */
export function getSampleRows(
  data: Record<string, unknown>[],
  count: number = 5
): Record<string, unknown>[] {
  return data.slice(0, count).map((row) => {
    const clean: Record<string, unknown> = {};
    Object.entries(row).forEach(([key, value]) => {
      if (!key.startsWith('__')) {
        clean[key] = value;
      }
    });
    return clean;
  });
}
