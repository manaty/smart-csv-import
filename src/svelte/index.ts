// Re-export types for convenience
export type {
  Schema,
  SchemaColumn,
  ColumnFormat,
  ColumnMapping,
  MappingResult,
  TransformResult,
  AIProviderConfig,
  CSVImporterEvents,
} from '../core/types';

// Re-export component prop types
export type { CSVImporterProps } from './CSVImporter.svelte';
export type { SchemaBuilderProps } from './SchemaBuilder.svelte';

// Svelte Components - these are exported at runtime by Vite
// @ts-ignore - Svelte components are handled by vite-plugin-svelte
export { default as CSVImporter } from './CSVImporter.svelte';
// @ts-ignore - Svelte components are handled by vite-plugin-svelte
export { default as SchemaBuilder } from './SchemaBuilder.svelte';
