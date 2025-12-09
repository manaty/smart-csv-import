/**
 * Backend-only exports
 *
 * Use this entry point for Node.js backends (NestJS, Express, etc.)
 * that only need the AI mapping utilities without the CSV parsing
 * or Svelte component dependencies.
 *
 * Usage:
 * import { buildMappingPrompt, parseAIResponse } from '@manaty/smart-csv-import/backend';
 */

export {
  buildMappingPrompt,
  parseAIResponse,
  AIMappingError,
} from './core/ai-mapper';

export type {
  SchemaColumnInfo,
} from './core/ai-mapper';

export type {
  ColumnMapping,
  AIProviderConfig,
  AIProvider,
} from './core/types';
