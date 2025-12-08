import { SvelteComponent } from 'svelte';
import type { Schema } from '../core/types';

export interface SchemaBuilderProps {
  /** Initial schema to edit */
  initialSchema?: Schema | null;
  /** Called when schema changes */
  onChange?: (schema: Schema) => void;
}

declare class SchemaBuilder extends SvelteComponent<SchemaBuilderProps> {}
export default SchemaBuilder;
