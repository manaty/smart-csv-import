<script lang="ts">
  import type { Schema, SchemaColumn, ColumnFormat } from '../core/types';
  import { validateSchema } from '../core/schema-validator';

  // Props
  interface Props {
    initialSchema?: Schema | null;
    onChange?: (schema: Schema) => void;
  }

  let {
    initialSchema = null,
    onChange = undefined,
  }: Props = $props();

  // Column definitions with internal IDs
  interface ColumnWithId extends SchemaColumn {
    id: number;
  }

  // Schema metadata
  let schemaName = $state(initialSchema?.name || 'my_import_schema');
  let schemaVersion = $state(initialSchema?.version || '1.0');
  let schemaDescription = $state(initialSchema?.description || '');

  let columns: ColumnWithId[] = $state(initialSchema?.columns.map((col, idx) => ({
    ...col,
    id: Date.now() + idx,
  })) || [
    { id: 1, name: 'first_name', format: 'text', mandatory: true, defaultValue: '', validation: '', description: 'First name' },
    { id: 2, name: 'last_name', format: 'text', mandatory: true, defaultValue: '', validation: '', description: 'Last name' },
    { id: 3, name: 'email', format: 'email', mandatory: true, defaultValue: '', validation: '', description: 'Email address' },
  ]);

  let copied = $state(false);

  // Available formats
  const formats: { value: ColumnFormat; label: string }[] = [
    { value: 'text', label: 'Text' },
    { value: 'number', label: 'Number' },
    { value: 'integer', label: 'Integer' },
    { value: 'decimal', label: 'Decimal' },
    { value: 'date', label: 'Date' },
    { value: 'datetime', label: 'DateTime' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'boolean', label: 'Boolean' },
    { value: 'url', label: 'URL' },
    { value: 'currency', label: 'Currency' },
  ];

  // Generate schema object
  let schema = $derived({
    $schema: 'csv-import-schema/v1',
    name: schemaName,
    version: schemaVersion,
    description: schemaDescription || undefined,
    columns: columns
      .filter((c) => c.name)
      .map(({ id, ...col }) => ({
        name: col.name,
        format: col.format,
        mandatory: col.mandatory,
        ...(col.defaultValue && { defaultValue: col.defaultValue }),
        ...(col.validation && { validation: col.validation }),
        ...(col.description && { description: col.description }),
      })),
    createdAt: new Date().toISOString(),
  } as Schema);

  // Notify parent on change
  $effect(() => {
    onChange?.(schema);
  });

  function addColumn() {
    columns = [
      ...columns,
      {
        id: Date.now(),
        name: '',
        format: 'text',
        mandatory: false,
        defaultValue: '',
        validation: '',
        description: '',
      },
    ];
  }

  function removeColumn(id: number) {
    columns = columns.filter((col) => col.id !== id);
  }

  function updateColumn(
    id: number,
    field: keyof ColumnWithId,
    value: string | boolean | ColumnFormat
  ) {
    columns = columns.map((col) =>
      col.id === id ? { ...col, [field]: value } : col
    );
  }

  function handleFormatChange(id: number, e: Event) {
    const target = e.target as HTMLSelectElement;
    updateColumn(id, 'format', target.value as ColumnFormat);
  }

  function copyToClipboard() {
    navigator.clipboard.writeText(JSON.stringify(schema, null, 2));
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  function downloadSchema() {
    const blob = new Blob([JSON.stringify(schema, null, 2)], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${schemaName}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function loadSchemaFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const loaded = JSON.parse(event.target?.result as string);
        const validated = validateSchema(loaded);

        if (!validated) {
          alert('Invalid schema file');
          return;
        }

        schemaName = validated.name;
        schemaVersion = validated.version;
        schemaDescription = validated.description || '';
        columns = validated.columns.map((col, idx) => ({
          ...col,
          id: Date.now() + idx,
          defaultValue: col.defaultValue || '',
          validation: col.validation || '',
          description: col.description || '',
        }));
      } catch {
        alert('Invalid JSON file');
      }
    };
    reader.readAsText(file);
  }
</script>

<div class="schema-builder">
  <div class="header">
    <h3>Schema Builder</h3>
    <p class="subtitle">Define the target CSV schema structure</p>
  </div>

  <!-- Metadata -->
  <div class="metadata-grid">
    <div class="field">
      <label for="schema-name">Schema Name</label>
      <input
        id="schema-name"
        type="text"
        bind:value={schemaName}
        placeholder="my_schema"
      />
    </div>
    <div class="field">
      <label for="schema-version">Version</label>
      <input
        id="schema-version"
        type="text"
        bind:value={schemaVersion}
        placeholder="1.0"
      />
    </div>
    <div class="field">
      <label for="schema-description">Description</label>
      <input
        id="schema-description"
        type="text"
        bind:value={schemaDescription}
        placeholder="Schema description..."
      />
    </div>
  </div>

  <!-- Columns -->
  <div class="columns-section">
    <div class="columns-header">
      <label>Column Definitions</label>
      <span class="badge">{columns.filter((c) => c.name).length} columns</span>
    </div>

    {#each columns as col (col.id)}
      <div class="column-row">
        <div class="column-field name">
          <label>Name *</label>
          <input
            type="text"
            value={col.name}
            oninput={(e) => updateColumn(col.id, 'name', e.currentTarget.value)}
            placeholder="column_name"
          />
        </div>
        <div class="column-field format">
          <label>Format</label>
          <select
            value={col.format}
            onchange={(e) => handleFormatChange(col.id, e)}
          >
            {#each formats as f}
              <option value={f.value}>{f.label}</option>
            {/each}
          </select>
        </div>
        <div class="column-field default">
          <label>Default</label>
          <input
            type="text"
            value={col.defaultValue}
            oninput={(e) => updateColumn(col.id, 'defaultValue', e.currentTarget.value)}
            placeholder="Default value"
          />
        </div>
        <div class="column-field validation">
          <label>Validation</label>
          <input
            type="text"
            value={col.validation}
            oninput={(e) => updateColumn(col.id, 'validation', e.currentTarget.value)}
            placeholder="regex pattern"
          />
        </div>
        <div class="column-field description">
          <label>Description</label>
          <input
            type="text"
            value={col.description}
            oninput={(e) => updateColumn(col.id, 'description', e.currentTarget.value)}
            placeholder="Field description"
          />
        </div>
        <div class="column-field mandatory">
          <label>
            <input
              type="checkbox"
              checked={col.mandatory}
              onchange={(e) => updateColumn(col.id, 'mandatory', e.currentTarget.checked)}
            />
            Required
          </label>
        </div>
        <div class="column-field actions">
          <button class="btn-delete" onclick={() => removeColumn(col.id)}>
            &times;
          </button>
        </div>
      </div>
    {/each}

    <button class="btn-add" onclick={addColumn}>
      + Add Column
    </button>
  </div>

  <!-- JSON Output -->
  <div class="json-section">
    <div class="json-header">
      <label>Generated Schema JSON</label>
      <div class="json-actions">
        <input
          type="file"
          accept=".json"
          onchange={loadSchemaFile}
          id="load-schema-input"
          hidden
        />
        <button onclick={() => document.getElementById('load-schema-input')?.click()}>
          Load
        </button>
        <button onclick={copyToClipboard}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <button onclick={downloadSchema}>Export</button>
      </div>
    </div>
    <div class="json-display">
      <pre>{JSON.stringify(schema, null, 2)}</pre>
    </div>
  </div>
</div>

<style>
  .schema-builder {
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 14px;
  }

  .header {
    margin-bottom: 20px;
  }

  .header h3 {
    margin: 0 0 4px 0;
    font-size: 18px;
  }

  .subtitle {
    margin: 0;
    color: #6b7280;
    font-size: 13px;
  }

  .metadata-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    padding: 16px;
    background: #f9fafb;
    border-radius: 8px;
    margin-bottom: 20px;
  }

  .field label {
    display: block;
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 4px;
  }

  .field input {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    font-size: 14px;
  }

  .field input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
  }

  .columns-section {
    margin-bottom: 20px;
  }

  .columns-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .columns-header label {
    font-weight: 600;
  }

  .badge {
    background: #e5e7eb;
    color: #374151;
    padding: 2px 10px;
    border-radius: 12px;
    font-size: 12px;
  }

  .column-row {
    display: grid;
    grid-template-columns: 2fr 1.5fr 1.5fr 1.5fr 2fr auto auto;
    gap: 8px;
    padding: 12px;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    margin-bottom: 8px;
    align-items: end;
  }

  .column-field label {
    display: block;
    font-size: 11px;
    color: #6b7280;
    margin-bottom: 4px;
  }

  .column-field input[type="text"],
  .column-field select {
    width: 100%;
    padding: 6px 10px;
    border: 1px solid #d1d5db;
    border-radius: 4px;
    font-size: 13px;
  }

  .column-field.mandatory {
    display: flex;
    align-items: center;
    padding-bottom: 6px;
  }

  .column-field.mandatory label {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    cursor: pointer;
    white-space: nowrap;
  }

  .column-field.mandatory input[type="checkbox"] {
    margin: 0;
  }

  .column-field.actions {
    padding-bottom: 6px;
  }

  .btn-delete {
    width: 28px;
    height: 28px;
    border: none;
    background: #fee2e2;
    color: #dc2626;
    border-radius: 4px;
    cursor: pointer;
    font-size: 18px;
    line-height: 1;
  }

  .btn-delete:hover {
    background: #fecaca;
  }

  .btn-add {
    width: 100%;
    padding: 10px;
    border: 2px dashed #d1d5db;
    background: transparent;
    border-radius: 8px;
    cursor: pointer;
    color: #6b7280;
    font-size: 14px;
  }

  .btn-add:hover {
    border-color: #3b82f6;
    color: #3b82f6;
  }

  .json-section {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    overflow: hidden;
  }

  .json-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: #f9fafb;
    border-bottom: 1px solid #e5e7eb;
  }

  .json-header label {
    font-weight: 600;
    font-size: 13px;
  }

  .json-actions {
    display: flex;
    gap: 8px;
  }

  .json-actions button {
    padding: 6px 12px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
  }

  .json-actions button:hover {
    background: #f3f4f6;
  }

  .json-display {
    background: #1f2937;
    color: #34d399;
    padding: 16px;
    max-height: 250px;
    overflow: auto;
  }

  .json-display pre {
    margin: 0;
    font-family: 'Monaco', 'Menlo', monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
