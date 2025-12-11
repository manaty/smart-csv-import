import type { Component } from 'svelte';
import type { Schema } from '../core/types';

export interface SchemaBuilderProps {
  /** Initial schema to edit */
  initialSchema?: Schema | null;
  /** Called when schema changes */
  onChange?: (schema: Schema) => void;
}

declare const SchemaBuilder: Component<SchemaBuilderProps>;
export default SchemaBuilder;
