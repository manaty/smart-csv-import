import type {
  Schema,
  ColumnMapping,
  MappingResult,
  TransformResult,
  ValidationError,
} from './types';
import { validateRow } from './schema-validator';

/**
 * Normalize a column name for comparison
 * Handles case, underscores, spaces, hyphens
 */
function normalizeColumnName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[-_\s]+/g, '') // Remove separators
    .trim();
}

/**
 * Auto-map source columns to target schema columns
 * Uses case-insensitive name matching
 *
 * @param sourceColumns - Column names from source CSV
 * @param schema - Target schema
 * @returns Mapping result with match quality analysis
 */
export function autoMapColumns(
  sourceColumns: string[],
  schema: Schema
): MappingResult {
  const mapping: ColumnMapping = {};
  const matched: string[] = [];
  const targetNames = schema.columns.map((c) => c.name);

  // Create normalized lookup for target columns
  const normalizedTargets = new Map<string, string>();
  schema.columns.forEach((col) => {
    normalizedTargets.set(normalizeColumnName(col.name), col.name);
  });

  // Try to match each source column
  sourceColumns.forEach((sourceCol) => {
    const normalizedSource = normalizeColumnName(sourceCol);
    const targetCol = normalizedTargets.get(normalizedSource);

    if (targetCol) {
      mapping[sourceCol] = targetCol;
      matched.push(targetCol);
    }
  });

  // Find missing target columns (not matched)
  const missing = targetNames.filter((t) => !matched.includes(t));

  // Find extra source columns (not mapped)
  const extra = sourceColumns.filter((s) => !mapping[s]);

  // Determine match status
  let status: 'perfect' | 'partial' | 'none';
  if (missing.length === 0) {
    status = 'perfect';
  } else if (matched.length > 0) {
    status = 'partial';
  } else {
    status = 'none';
  }

  return {
    status,
    matched,
    missing,
    extra,
    mapping,
  };
}

/**
 * Check if a mapping covers all mandatory columns
 *
 * @param mapping - Column mapping to check
 * @param schema - Target schema
 * @returns Array of unmapped mandatory column names
 */
export function getUnmappedMandatoryColumns(
  mapping: ColumnMapping,
  schema: Schema
): string[] {
  const mappedTargets = new Set(Object.values(mapping).filter(Boolean));

  return schema.columns
    .filter((col) => col.mandatory && !mappedTargets.has(col.name))
    .map((col) => col.name);
}

/**
 * Apply column mapping to transform source data to target schema
 *
 * @param data - Source data rows
 * @param mapping - Column mapping (source -> target)
 * @param schema - Target schema for validation and defaults
 * @returns Transformation result with valid/error rows
 */
export function applyMapping(
  data: Record<string, unknown>[],
  mapping: ColumnMapping,
  schema: Schema
): TransformResult {
  const errors = new Map<number, ValidationError[]>();
  const transformedData: Record<string, unknown>[] = [];
  const validRows: Record<string, unknown>[] = [];
  const errorRows: Record<string, unknown>[] = [];

  // Create reverse mapping for quick lookup (target -> source)
  const reverseMapping = new Map<string, string>();
  Object.entries(mapping).forEach(([source, target]) => {
    if (target) {
      reverseMapping.set(target, source);
    }
  });

  data.forEach((row, index) => {
    const rowIndex = typeof row.__rowIndex === 'number' ? row.__rowIndex : index;
    const newRow: Record<string, unknown> = { __rowIndex: rowIndex };

    // Map each target column
    schema.columns.forEach((col) => {
      const sourceCol = reverseMapping.get(col.name);

      if (sourceCol && row[sourceCol] !== undefined && row[sourceCol] !== '') {
        newRow[col.name] = row[sourceCol];
      } else if (col.defaultValue !== undefined) {
        newRow[col.name] = col.defaultValue;
      } else {
        newRow[col.name] = '';
      }
    });

    // Validate the transformed row
    const validation = validateRow(newRow, schema, rowIndex);

    if (validation.hasError) {
      errors.set(rowIndex, validation.errors);
      newRow.__hasError = true;
      errorRows.push(newRow);
    } else {
      validRows.push(newRow);
    }

    transformedData.push(newRow);
  });

  return {
    data: transformedData,
    validRows,
    errorRows,
    errors,
    stats: {
      total: data.length,
      valid: validRows.length,
      invalid: errorRows.length,
    },
  };
}

/**
 * Merge two mappings, with the second taking precedence
 *
 * @param base - Base mapping
 * @param override - Override mapping
 * @returns Merged mapping
 */
export function mergeMappings(
  base: ColumnMapping,
  override: ColumnMapping
): ColumnMapping {
  return { ...base, ...override };
}

/**
 * Invert a mapping (target -> source)
 *
 * @param mapping - Source to target mapping
 * @returns Target to source mapping
 */
export function invertMapping(
  mapping: ColumnMapping
): Record<string, string> {
  const inverted: Record<string, string> = {};

  Object.entries(mapping).forEach(([source, target]) => {
    if (target) {
      inverted[target] = source;
    }
  });

  return inverted;
}

/**
 * Create a mapping from arrays of source and target column names
 *
 * @param sourceColumns - Source column names
 * @param targetColumns - Corresponding target column names
 * @returns Column mapping
 */
export function createMappingFromArrays(
  sourceColumns: string[],
  targetColumns: (string | null)[]
): ColumnMapping {
  const mapping: ColumnMapping = {};

  sourceColumns.forEach((source, index) => {
    mapping[source] = targetColumns[index] ?? null;
  });

  return mapping;
}
