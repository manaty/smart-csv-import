import type {
  Schema,
  SchemaColumn,
  ColumnFormat,
  ValidationError,
  RowValidationResult,
} from './types';

/**
 * Valid column formats
 */
const VALID_FORMATS: ColumnFormat[] = [
  'text',
  'number',
  'integer',
  'decimal',
  'date',
  'datetime',
  'email',
  'phone',
  'boolean',
  'url',
  'currency',
];

/**
 * Validate a schema object structure
 *
 * @param schema - Object to validate as schema
 * @returns Valid schema or null if invalid
 */
export function validateSchema(schema: unknown): Schema | null {
  if (!schema || typeof schema !== 'object') {
    return null;
  }

  const s = schema as Record<string, unknown>;

  // Required fields
  if (typeof s.name !== 'string' || !s.name) {
    return null;
  }

  if (!Array.isArray(s.columns)) {
    return null;
  }

  // Validate columns
  const validColumns: SchemaColumn[] = [];
  for (const col of s.columns) {
    if (!col || typeof col !== 'object') {
      return null;
    }

    const c = col as Record<string, unknown>;

    if (typeof c.name !== 'string' || !c.name) {
      return null;
    }

    if (typeof c.format !== 'string' || !VALID_FORMATS.includes(c.format as ColumnFormat)) {
      return null;
    }

    validColumns.push({
      name: c.name,
      format: c.format as ColumnFormat,
      mandatory: Boolean(c.mandatory),
      defaultValue: typeof c.defaultValue === 'string' ? c.defaultValue : undefined,
      validation: typeof c.validation === 'string' ? c.validation : undefined,
      description: typeof c.description === 'string' ? c.description : undefined,
    });
  }

  return {
    $schema: typeof s.$schema === 'string' ? s.$schema : 'csv-import-schema/v1',
    name: s.name,
    version: typeof s.version === 'string' ? s.version : '1.0',
    description: typeof s.description === 'string' ? s.description : undefined,
    columns: validColumns,
    createdAt: typeof s.createdAt === 'string' ? s.createdAt : undefined,
  };
}

/**
 * Validate a single cell value against its column format
 *
 * @param value - Cell value to validate
 * @param column - Column definition
 * @returns Error message or null if valid
 */
export function validateCell(
  value: unknown,
  column: SchemaColumn
): string | null {
  const strValue = value === null || value === undefined ? '' : String(value).trim();

  // Check mandatory
  if (column.mandatory && strValue === '') {
    return 'Required field';
  }

  // Empty non-mandatory fields are valid
  if (strValue === '') {
    return null;
  }

  // Format-specific validation
  switch (column.format) {
    case 'email':
      if (!/^[\w-\.]+@([\w-]+\.)+[\w-]{2,}$/i.test(strValue)) {
        return 'Invalid email format';
      }
      break;

    case 'number':
    case 'decimal':
    case 'currency':
      // Allow currency symbols and common separators
      const numValue = strValue.replace(/[$,€£\s]/g, '');
      if (isNaN(parseFloat(numValue))) {
        return 'Invalid number';
      }
      break;

    case 'integer':
      if (!/^-?\d+$/.test(strValue)) {
        return 'Invalid integer';
      }
      break;

    case 'date':
    case 'datetime':
      if (isNaN(Date.parse(strValue))) {
        return 'Invalid date';
      }
      break;

    case 'url':
      try {
        new URL(strValue);
      } catch {
        return 'Invalid URL';
      }
      break;

    case 'boolean':
      const lower = strValue.toLowerCase();
      if (!['true', 'false', '1', '0', 'yes', 'no', 'y', 'n'].includes(lower)) {
        return 'Invalid boolean';
      }
      break;

    case 'phone':
      // At least 7 digits
      if (strValue.replace(/\D/g, '').length < 7) {
        return 'Invalid phone number';
      }
      break;

    case 'text':
    default:
      // Text has no format validation
      break;
  }

  // Custom regex validation
  if (column.validation) {
    try {
      const regex = new RegExp(column.validation);
      if (!regex.test(strValue)) {
        return 'Validation pattern failed';
      }
    } catch {
      // Invalid regex, skip validation
    }
  }

  return null;
}

/**
 * Validate a single row against the schema
 *
 * @param row - Row data to validate
 * @param schema - Schema to validate against
 * @param rowIndex - Original row index
 * @returns Validation result for the row
 */
export function validateRow(
  row: Record<string, unknown>,
  schema: Schema,
  rowIndex: number = 0
): RowValidationResult {
  const errors: ValidationError[] = [];

  for (const column of schema.columns) {
    const value = row[column.name];
    const error = validateCell(value, column);

    if (error) {
      errors.push({
        column: column.name,
        message: error,
      });
    }
  }

  return {
    rowIndex,
    errors,
    hasError: errors.length > 0,
  };
}

/**
 * Validate all rows against the schema
 *
 * @param data - Array of rows to validate
 * @param schema - Schema to validate against
 * @returns Map of row index to validation errors
 */
export function validateAllRows(
  data: Record<string, unknown>[],
  schema: Schema
): Map<number, ValidationError[]> {
  const errorMap = new Map<number, ValidationError[]>();

  data.forEach((row, index) => {
    const rowIndex = typeof row.__rowIndex === 'number' ? row.__rowIndex : index;
    const result = validateRow(row, schema, rowIndex);

    if (result.hasError) {
      errorMap.set(rowIndex, result.errors);
    }
  });

  return errorMap;
}

/**
 * Check if a schema has all required columns
 *
 * @param schema - Schema to check
 * @returns Array of mandatory column names
 */
export function getMandatoryColumns(schema: Schema): string[] {
  return schema.columns.filter((col) => col.mandatory).map((col) => col.name);
}

/**
 * Get column by name from schema
 *
 * @param schema - Schema to search
 * @param name - Column name
 * @returns Column definition or undefined
 */
export function getColumnByName(
  schema: Schema,
  name: string
): SchemaColumn | undefined {
  return schema.columns.find(
    (col) => col.name.toLowerCase() === name.toLowerCase()
  );
}
