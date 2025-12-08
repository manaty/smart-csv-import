import { SvelteComponent } from 'svelte';
import type {
  Schema,
  AIProviderConfig,
  CSVParseResult,
  MappingResult,
  TransformResult,
} from '../core/types';

export interface CSVImporterProps {
  /** Target schema definition */
  schema: Schema;
  /** Optional AI configuration for smart mapping */
  aiConfig?: AIProviderConfig;
  /** Maximum file size in MB (default: 20) */
  maxFileSizeMb?: number;
  /** Show schema column badges (default: true) */
  showSchemaPreview?: boolean;
  /** Show mapping status details (default: true) */
  showMappingDetails?: boolean;
  /** Allow inline cell editing (default: true) */
  enableInlineEditing?: boolean;
  /** Rows per page (default: 10) */
  pageSize?: number;
  /** Called when CSV is parsed */
  onParse?: (result: CSVParseResult) => void;
  /** Called when columns are mapped */
  onMap?: (result: MappingResult) => void;
  /** Called when data is transformed */
  onTransform?: (result: TransformResult) => void;
  /** Called with valid rows */
  onValidData?: (data: Record<string, unknown>[]) => void;
  /** Called on errors */
  onError?: (error: Error) => void;
}

declare class CSVImporter extends SvelteComponent<CSVImporterProps> {}
export default CSVImporter;
