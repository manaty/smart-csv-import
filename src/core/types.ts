/**
 * Supported column data formats for validation
 */
export type ColumnFormat =
  | 'text'
  | 'number'
  | 'integer'
  | 'decimal'
  | 'date'
  | 'datetime'
  | 'email'
  | 'phone'
  | 'boolean'
  | 'url'
  | 'currency';

/**
 * Schema column definition
 */
export interface SchemaColumn {
  /** Column name (used as key in output) */
  name: string;
  /** Data format for validation */
  format: ColumnFormat;
  /** Whether this column is required */
  mandatory: boolean;
  /** Default value if source is empty */
  defaultValue?: string;
  /** Custom regex validation pattern */
  validation?: string;
  /** Human-readable description */
  description?: string;
}

/**
 * Complete schema definition for CSV import
 */
export interface Schema {
  /** Schema version identifier */
  $schema: string;
  /** Schema name */
  name: string;
  /** Schema version */
  version: string;
  /** Optional description */
  description?: string;
  /** Column definitions */
  columns: SchemaColumn[];
  /** Creation timestamp */
  createdAt?: string;
}

/**
 * Mapping from source column names to target column names
 * null value means the source column is not mapped
 */
export interface ColumnMapping {
  [sourceColumn: string]: string | null;
}

/**
 * Result of column matching analysis
 */
export interface MappingResult {
  /** Match quality: perfect (all matched), partial (some matched), none */
  status: 'perfect' | 'partial' | 'none';
  /** List of successfully matched target column names */
  matched: string[];
  /** List of target columns not found in source */
  missing: string[];
  /** List of source columns not mapped to any target */
  extra: string[];
  /** The actual column mapping */
  mapping: ColumnMapping;
}

/**
 * Single validation error for a cell
 */
export interface ValidationError {
  /** Column name where error occurred */
  column: string;
  /** Error message */
  message: string;
}

/**
 * Validation result for a single row
 */
export interface RowValidationResult {
  /** Original row index */
  rowIndex: number;
  /** List of errors for this row */
  errors: ValidationError[];
  /** Whether this row has any errors */
  hasError: boolean;
}

/**
 * Complete transformation result
 */
export interface TransformResult {
  /** All transformed data rows */
  data: Record<string, unknown>[];
  /** Only rows without validation errors */
  validRows: Record<string, unknown>[];
  /** Only rows with validation errors */
  errorRows: Record<string, unknown>[];
  /** Map of row index to validation errors */
  errors: Map<number, ValidationError[]>;
  /** Summary statistics */
  stats: {
    total: number;
    valid: number;
    invalid: number;
  };
}

/**
 * Supported AI providers for column mapping
 */
export type AIProvider = 'openai' | 'anthropic' | 'custom' | 'structured';

/**
 * Configuration for AI-assisted column mapping
 */
export interface AIProviderConfig {
  /** AI provider to use */
  provider: AIProvider;
  /** API key for the provider (or auth token for structured) */
  apiKey: string;
  /** Model to use (provider-specific) */
  model?: string;
  /** Custom endpoint URL (for 'custom' or 'structured' provider) */
  endpoint?: string;
  /**
   * Custom headers to send with the request (for 'structured' provider)
   * Useful for passing organization IDs or other auth headers
   */
  headers?: Record<string, string>;
}

/**
 * Options for CSV parsing
 */
export interface CSVParseOptions {
  /** Delimiter character (default: auto-detect) */
  delimiter?: string;
  /** Whether first row is header (default: true) */
  header?: boolean;
  /** Skip empty lines (default: true) */
  skipEmptyLines?: boolean;
  /** Encoding (default: UTF-8) */
  encoding?: string;
}

/**
 * Parsed CSV data result
 */
export interface CSVParseResult {
  /** Parsed data rows */
  data: Record<string, unknown>[];
  /** Column names from header */
  columns: string[];
  /** Any parsing errors */
  errors: Array<{
    type: string;
    code: string;
    message: string;
    row?: number;
  }>;
}

/**
 * Configuration for the CSV mapper
 */
export interface CSVMapperConfig {
  /** Target schema */
  schema: Schema;
  /** Optional AI configuration for smart mapping */
  aiConfig?: AIProviderConfig;
  /** Progress callback */
  onProgress?: (progress: number) => void;
}

/**
 * Events emitted by the CSV importer
 */
export interface CSVImporterEvents {
  /** File uploaded and parsed */
  onParse?: (result: CSVParseResult) => void;
  /** Columns mapped (auto or AI) */
  onMap?: (result: MappingResult) => void;
  /** Data transformed and validated */
  onTransform?: (result: TransformResult) => void;
  /** Valid rows ready for export */
  onValidData?: (data: Record<string, unknown>[]) => void;
  /** Error rows available */
  onErrorData?: (data: Record<string, unknown>[], errors: Map<number, ValidationError[]>) => void;
  /** General error */
  onError?: (error: Error) => void;
}
