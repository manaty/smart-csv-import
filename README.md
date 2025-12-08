# Smart CSV Import

A framework-agnostic CSV import library with schema validation, auto-mapping, and optional AI-assisted column mapping.

## Features

- **Schema-based validation**: Define your target CSV structure with column types, validation rules, and defaults
- **Auto column mapping**: Automatically maps source columns to target schema using case-insensitive matching
- **AI-assisted mapping**: Optional OpenAI/Anthropic integration for intelligent column mapping when auto-mapping fails
- **Inline editing**: Edit data directly in the preview table before export
- **Error handling**: Validates each row and provides detailed error information
- **Framework support**: Core logic is framework-agnostic, with Svelte components included

## Installation

```bash
npm install @manaty/smart-csv-import
```

## Usage

### Core Library (Framework-agnostic)

```typescript
import {
  parseCSV,
  autoMapColumns,
  applyMapping,
  validateSchema,
  downloadCSV,
} from '@manaty/smart-csv-import/core';

// Define your schema
const schema = {
  $schema: 'csv-import-schema/v1',
  name: 'contacts',
  version: '1.0',
  columns: [
    { name: 'first_name', format: 'text', mandatory: true },
    { name: 'last_name', format: 'text', mandatory: true },
    { name: 'email', format: 'email', mandatory: true },
    { name: 'phone', format: 'phone', mandatory: false },
  ],
};

// Parse CSV file
const { data, columns } = await parseCSV(file);

// Auto-map columns
const mappingResult = autoMapColumns(columns, schema);
console.log(mappingResult.status); // 'perfect', 'partial', or 'none'

// Apply mapping and validate
const result = applyMapping(data, mappingResult.mapping, schema);
console.log(`Valid: ${result.stats.valid}, Invalid: ${result.stats.invalid}`);

// Download valid rows
downloadCSV(result.validRows, 'import.csv');
```

### Svelte Components

```svelte
<script>
  import { CSVImporter, SchemaBuilder } from '@manaty/smart-csv-import/svelte';
  import type { Schema, TransformResult } from '@manaty/smart-csv-import/svelte';

  const schema: Schema = {
    $schema: 'csv-import-schema/v1',
    name: 'products',
    version: '1.0',
    columns: [
      { name: 'sku', format: 'text', mandatory: true },
      { name: 'name', format: 'text', mandatory: true },
      { name: 'price', format: 'currency', mandatory: true },
      { name: 'quantity', format: 'integer', mandatory: false, defaultValue: '0' },
    ],
  };

  function handleTransform(result: TransformResult) {
    console.log('Valid rows:', result.validRows);
    console.log('Error rows:', result.errorRows);
  }
</script>

<CSVImporter
  {schema}
  onTransform={handleTransform}
  maxFileSizeMb={20}
  enableInlineEditing={true}
/>
```

### With AI Mapping

```svelte
<script>
  import { CSVImporter } from '@manaty/smart-csv-import/svelte';

  const aiConfig = {
    provider: 'openai',
    apiKey: 'sk-...',
    model: 'gpt-4o-mini',
  };
</script>

<CSVImporter
  {schema}
  {aiConfig}
  onTransform={handleTransform}
/>
```

## Schema Definition

```typescript
interface Schema {
  $schema: string;           // Schema version identifier
  name: string;              // Schema name
  version: string;           // Schema version
  description?: string;      // Optional description
  columns: SchemaColumn[];   // Column definitions
}

interface SchemaColumn {
  name: string;              // Column name (used as key in output)
  format: ColumnFormat;      // Data format for validation
  mandatory: boolean;        // Whether this column is required
  defaultValue?: string;     // Default value if source is empty
  validation?: string;       // Custom regex validation pattern
  description?: string;      // Human-readable description
}

type ColumnFormat =
  | 'text'      // Any text
  | 'number'    // Numeric value (allows currency symbols)
  | 'integer'   // Integer only
  | 'decimal'   // Decimal number
  | 'date'      // Date (parsed by Date.parse)
  | 'datetime'  // DateTime (parsed by Date.parse)
  | 'email'     // Email address
  | 'phone'     // Phone number (min 7 digits)
  | 'boolean'   // true/false/yes/no/1/0
  | 'url'       // Valid URL
  | 'currency'; // Numeric with currency symbols
```

## Column Mapping

The library uses a two-stage mapping approach:

1. **Auto-mapping**: Attempts to match source columns to target schema using normalized name comparison (case-insensitive, ignores separators)

2. **AI mapping** (optional): When auto-mapping produces incomplete results, AI can analyze column names and sample data to suggest mappings

### Mapping Status

- `perfect`: All target columns found in source
- `partial`: Some columns matched, some missing
- `none`: No columns could be matched

## API Reference

### Core Functions

#### `parseCSV(file: File | string, options?: CSVParseOptions): Promise<CSVParseResult>`
Parse a CSV file and return structured data.

#### `autoMapColumns(sourceColumns: string[], schema: Schema): MappingResult`
Automatically map source columns to target schema.

#### `applyMapping(data: any[], mapping: ColumnMapping, schema: Schema): TransformResult`
Apply column mapping and validate all rows.

#### `validateRow(row: Record<string, unknown>, schema: Schema): RowValidationResult`
Validate a single row against the schema.

#### `downloadCSV(data: any[], filename: string, columns?: string[]): void`
Download data as a CSV file.

#### `aiMapColumns(sourceColumns: string[], sampleData: any[], schema: Schema, config: AIProviderConfig, hints?: string): Promise<ColumnMapping>`
Use AI to map columns (requires API key).

### Svelte Components

#### `<CSVImporter>`

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `schema` | `Schema` | required | Target schema definition |
| `aiConfig` | `AIProviderConfig` | - | AI provider configuration |
| `maxFileSizeMb` | `number` | `20` | Maximum file size in MB |
| `showSchemaPreview` | `boolean` | `true` | Show schema badges |
| `showMappingDetails` | `boolean` | `true` | Show mapping details |
| `enableInlineEditing` | `boolean` | `true` | Allow editing cells |
| `pageSize` | `number` | `10` | Rows per page |
| `onParse` | `function` | - | Called when CSV is parsed |
| `onMap` | `function` | - | Called when columns are mapped |
| `onTransform` | `function` | - | Called when data is transformed |
| `onValidData` | `function` | - | Called with valid rows |
| `onError` | `function` | - | Called on errors |

#### `<SchemaBuilder>`

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `initialSchema` | `Schema` | - | Initial schema to edit |
| `onChange` | `function` | - | Called when schema changes |

## Demo

Open `demo/csv-mapper.html` in a browser for a standalone demo.

## License

MIT
