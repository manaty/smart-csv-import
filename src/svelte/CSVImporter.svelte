<script lang="ts">
  import type {
    Schema,
    ColumnMapping,
    MappingResult,
    TransformResult,
    AIProviderConfig,
    CSVParseResult,
    ValidationError,
  } from '../core/types';
  import { parseCSV, downloadCSV, getSampleRows } from '../core/csv-parser';
  import { autoMapColumns, applyMapping } from '../core/column-mapper';
  import { aiMapColumns, isAIMappingAvailable } from '../core/ai-mapper';

  // Props
  interface Props {
    schema: Schema;
    aiConfig?: AIProviderConfig;
    maxFileSizeMb?: number;
    showSchemaPreview?: boolean;
    showMappingDetails?: boolean;
    enableInlineEditing?: boolean;
    pageSize?: number;
    onParse?: (result: CSVParseResult) => void;
    onMap?: (result: MappingResult) => void;
    onTransform?: (result: TransformResult) => void;
    onValidData?: (data: Record<string, unknown>[]) => void;
    onError?: (error: Error) => void;
  }

  let {
    schema,
    aiConfig = undefined,
    maxFileSizeMb = 20,
    showSchemaPreview = true,
    showMappingDetails = true,
    enableInlineEditing = true,
    pageSize = 10,
    onParse = undefined,
    onMap = undefined,
    onTransform = undefined,
    onValidData = undefined,
    onError = undefined,
  }: Props = $props();

  // Internal state
  let sourceData: Record<string, unknown>[] = $state([]);
  let sourceColumns: string[] = $state([]);
  let transformedData: Record<string, unknown>[] = $state([]);
  let validRows: Record<string, unknown>[] = $state([]);
  let errorRows: Record<string, unknown>[] = $state([]);
  let errors: Map<number, ValidationError[]> = $state(new Map());
  let mapping: ColumnMapping = $state({});
  let mappingResult: MappingResult | null = $state(null);
  let mappingSource: 'auto' | 'ai' | null = $state(null);

  let fileName: string = $state('');
  let isDragging: boolean = $state(false);
  let isLoading: boolean = $state(false);
  let aiHints: string = $state('');
  let activeTab: 'source' | 'transformed' = $state('source');
  let currentPage: number = $state(0);

  // Computed
  let columns = $derived(schema?.columns || []);
  let targetColumnNames = $derived(columns.map((c) => c.name));
  let needsAIMapping = $derived(mappingResult?.status === 'none' ||
    (mappingResult?.status === 'partial' && (mappingResult?.missing?.length || 0) > 0));
  let aiAvailable = $derived(isAIMappingAvailable(aiConfig));
  let totalPages = $derived(Math.ceil((activeTab === 'source' ? sourceData : transformedData).length / pageSize));
  let displayData = $derived(activeTab === 'source' ? sourceData : transformedData);
  let displayColumns = $derived(activeTab === 'source' ? sourceColumns : targetColumnNames);
  let pagedData = $derived(displayData.slice(currentPage * pageSize, (currentPage + 1) * pageSize));

  // File handling
  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    isDragging = true;
  }

  function handleDragLeave() {
    isDragging = false;
  }

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    isDragging = false;
    const file = e.dataTransfer?.files[0];
    if (file) await processFile(file);
  }

  async function handleFileInput(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) await processFile(file);
  }

  async function processFile(file: File) {
    // Validate file type
    if (!file.name.endsWith('.csv')) {
      const error = new Error('Please upload a CSV file');
      onError?.(error);
      return;
    }

    // Validate file size
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > maxFileSizeMb) {
      const error = new Error(`File size exceeds ${maxFileSizeMb}MB limit`);
      onError?.(error);
      return;
    }

    fileName = file.name;
    isLoading = true;

    try {
      // Reset state
      transformedData = [];
      validRows = [];
      errorRows = [];
      errors = new Map();
      mapping = {};
      mappingResult = null;
      mappingSource = null;
      currentPage = 0;

      // Parse CSV
      const result = await parseCSV(file);
      sourceData = result.data;
      sourceColumns = result.columns;
      onParse?.(result);

      // Auto-map columns
      if (columns.length > 0 && sourceColumns.length > 0) {
        mappingResult = autoMapColumns(sourceColumns, schema);
        onMap?.(mappingResult);

        // If we have matches, apply mapping automatically
        if (mappingResult.status === 'perfect' || mappingResult.status === 'partial') {
          mapping = mappingResult.mapping;
          mappingSource = 'auto';
          applyCurrentMapping();
          activeTab = 'transformed';
        }
      }
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      isLoading = false;
    }
  }

  function applyCurrentMapping() {
    const result = applyMapping(sourceData, mapping, schema);
    transformedData = result.data;
    validRows = result.validRows;
    errorRows = result.errorRows;
    errors = result.errors;
    onTransform?.(result);
    onValidData?.(result.validRows);
  }

  async function runAIMapping() {
    if (!aiConfig || !aiAvailable) return;

    isLoading = true;
    try {
      const sampleData = getSampleRows(sourceData, 5);
      const aiMapping = await aiMapColumns(
        sourceColumns,
        sampleData,
        schema,
        aiConfig,
        aiHints || undefined
      );

      mapping = aiMapping;
      mappingSource = 'ai';
      mappingResult = autoMapColumns(sourceColumns, schema); // Recalculate status
      applyCurrentMapping();
      activeTab = 'transformed';
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      isLoading = false;
    }
  }

  function updateCell(rowIndex: number, column: string, value: string) {
    if (!enableInlineEditing) return;

    const actualIndex = currentPage * pageSize + rowIndex;
    if (activeTab === 'transformed') {
      transformedData[actualIndex] = { ...transformedData[actualIndex], [column]: value };
      transformedData = transformedData; // Trigger reactivity
      // Re-validate after edit
      applyCurrentMapping();
    }
  }

  function downloadValid() {
    if (validRows.length === 0) return;
    downloadCSV(validRows, 'import_valid.csv', targetColumnNames);
  }

  function downloadErrors() {
    if (errorRows.length === 0) return;
    downloadCSV(errorRows, 'import_errors.csv', targetColumnNames);
  }

  function getRowErrors(rowIndex: number): ValidationError[] {
    const actualIndex = currentPage * pageSize + rowIndex;
    const row = displayData[actualIndex];
    const idx = typeof row?.__rowIndex === 'number' ? row.__rowIndex : actualIndex;
    return errors.get(idx) || [];
  }

  function hasRowError(rowIndex: number): boolean {
    return getRowErrors(rowIndex).length > 0;
  }

  function getCellError(rowIndex: number, column: string): string | undefined {
    const rowErrors = getRowErrors(rowIndex);
    return rowErrors.find((e) => e.column === column)?.message;
  }
</script>

<div class="csv-importer">
  <!-- Schema Preview -->
  {#if showSchemaPreview && columns.length > 0}
    <div class="schema-preview">
      <div class="schema-badges">
        {#each columns as col}
          <span class="badge" class:mandatory={col.mandatory}>
            {col.name}
            <span class="format">({col.format})</span>
          </span>
        {/each}
      </div>
    </div>
  {/if}

  <!-- File Upload Zone -->
  <div
    class="dropzone"
    class:dragging={isDragging}
    class:has-file={fileName}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
    ondrop={handleDrop}
    role="button"
    tabindex="0"
    onclick={() => document.getElementById('csv-file-input')?.click()}
    onkeypress={(e) => e.key === 'Enter' && document.getElementById('csv-file-input')?.click()}
  >
    <input
      id="csv-file-input"
      type="file"
      accept=".csv"
      onchange={handleFileInput}
      hidden
    />
    {#if isLoading}
      <div class="loading">Processing...</div>
    {:else if fileName}
      <div class="file-info">
        <strong>{fileName}</strong>
        <span>({sourceData.length} rows)</span>
      </div>
    {:else}
      <div class="upload-prompt">
        <span>Drop CSV file here or click to browse</span>
        <small>Max size: {maxFileSizeMb}MB</small>
      </div>
    {/if}
  </div>

  <!-- Mapping Status -->
  {#if mappingResult && sourceData.length > 0}
    <div class="mapping-status" class:perfect={mappingResult.status === 'perfect'} class:partial={mappingResult.status === 'partial'} class:none={mappingResult.status === 'none'}>
      <div class="status-header">
        {#if mappingResult.status === 'perfect'}
          <span class="icon">&#10003;</span>
          <strong>Perfect column match</strong>
          {#if mappingSource === 'auto'}
            <span class="tag auto">Auto-mapped</span>
          {/if}
        {:else if mappingResult.status === 'partial'}
          <span class="icon">!</span>
          <strong>Partial match</strong>
          {#if mappingSource}
            <span class="tag {mappingSource}">{mappingSource === 'auto' ? 'Auto' : 'AI'}</span>
          {/if}
        {:else}
          <span class="icon">&#10007;</span>
          <strong>No matching columns</strong>
        {/if}
      </div>

      {#if showMappingDetails}
        <div class="status-details">
          {#if mappingResult.matched.length > 0}
            <p class="matched">Matched: {mappingResult.matched.join(', ')}</p>
          {/if}
          {#if mappingResult.missing.length > 0}
            <p class="missing">Missing: {mappingResult.missing.join(', ')}</p>
          {/if}
          {#if mappingResult.extra.length > 0}
            <p class="extra">Extra: {mappingResult.extra.join(', ')}</p>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  <!-- AI Mapping Section -->
  {#if needsAIMapping && sourceData.length > 0}
    <div class="ai-mapping">
      <h4>AI Column Mapping</h4>
      {#if aiAvailable}
        <div class="ai-controls">
          <input
            type="text"
            bind:value={aiHints}
            placeholder="Optional hints (e.g., 'fname' maps to 'first_name')"
          />
          <button onclick={runAIMapping} disabled={isLoading}>
            {isLoading ? 'Mapping...' : 'Run AI Mapping'}
          </button>
        </div>
      {:else}
        <p class="ai-unavailable">AI mapping not configured. Provide aiConfig prop to enable.</p>
      {/if}
    </div>
  {/if}

  <!-- Data Tables -->
  {#if sourceData.length > 0 || transformedData.length > 0}
    <div class="data-section">
      <!-- Stats and Actions -->
      <div class="data-header">
        <div class="stats">
          {#if transformedData.length > 0}
            <span class="stat valid">{validRows.length} valid</span>
            {#if errorRows.length > 0}
              <span class="stat error">{errorRows.length} errors</span>
            {/if}
          {/if}
        </div>
        <div class="actions">
          {#if transformedData.length > 0}
            <button class="btn-valid" onclick={downloadValid} disabled={validRows.length === 0}>
              Download Valid ({validRows.length})
            </button>
            {#if errorRows.length > 0}
              <button class="btn-error" onclick={downloadErrors}>
                Download Errors ({errorRows.length})
              </button>
            {/if}
          {/if}
        </div>
      </div>

      <!-- Tabs -->
      <div class="tabs">
        <button
          class:active={activeTab === 'source'}
          onclick={() => { activeTab = 'source'; currentPage = 0; }}
        >
          Source ({sourceData.length})
        </button>
        <button
          class:active={activeTab === 'transformed'}
          onclick={() => { activeTab = 'transformed'; currentPage = 0; }}
        >
          Transformed ({transformedData.length})
        </button>
      </div>

      <!-- Table -->
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th class="row-num">#</th>
              {#each displayColumns as col}
                <th>{col}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each pagedData as row, rowIndex}
              <tr class:error-row={activeTab === 'transformed' && hasRowError(rowIndex)}>
                <td class="row-num">
                  {currentPage * pageSize + rowIndex + 1}
                  {#if activeTab === 'transformed' && hasRowError(rowIndex)}
                    <span class="error-icon">!</span>
                  {/if}
                </td>
                {#each displayColumns as col}
                  <td class:cell-error={activeTab === 'transformed' && getCellError(rowIndex, col)}>
                    {#if enableInlineEditing && activeTab === 'transformed'}
                      <input
                        type="text"
                        value={row[col] ?? ''}
                        oninput={(e) => updateCell(rowIndex, col, e.currentTarget.value)}
                        title={getCellError(rowIndex, col) || ''}
                      />
                    {:else}
                      {row[col] ?? ''}
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      {#if totalPages > 1}
        <div class="pagination">
          <span>
            Showing {currentPage * pageSize + 1}-{Math.min((currentPage + 1) * pageSize, displayData.length)} of {displayData.length}
          </span>
          <div class="page-controls">
            <button onclick={() => currentPage = Math.max(0, currentPage - 1)} disabled={currentPage === 0}>
              Prev
            </button>
            <span>{currentPage + 1} / {totalPages}</span>
            <button onclick={() => currentPage = Math.min(totalPages - 1, currentPage + 1)} disabled={currentPage >= totalPages - 1}>
              Next
            </button>
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .csv-importer {
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 14px;
  }

  .schema-preview {
    padding: 12px;
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .schema-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    background: #e0e7ff;
    color: #3730a3;
    border-radius: 16px;
    font-size: 12px;
  }

  .badge.mandatory {
    background: #3b82f6;
    color: white;
  }

  .badge .format {
    opacity: 0.7;
  }

  .dropzone {
    border: 2px dashed #d1d5db;
    border-radius: 8px;
    padding: 32px;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
    margin-bottom: 16px;
  }

  .dropzone:hover,
  .dropzone.dragging {
    border-color: #3b82f6;
    background: #eff6ff;
  }

  .dropzone.has-file {
    border-color: #10b981;
    background: #ecfdf5;
  }

  .upload-prompt {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: #6b7280;
  }

  .upload-prompt small {
    color: #9ca3af;
  }

  .file-info {
    color: #059669;
  }

  .loading {
    color: #3b82f6;
  }

  .mapping-status {
    padding: 16px;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .mapping-status.perfect {
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
  }

  .mapping-status.partial {
    background: #fefce8;
    border: 1px solid #fde047;
  }

  .mapping-status.none {
    background: #fef2f2;
    border: 1px solid #fecaca;
  }

  .status-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .status-header .icon {
    font-weight: bold;
  }

  .mapping-status.perfect .icon { color: #059669; }
  .mapping-status.partial .icon { color: #ca8a04; }
  .mapping-status.none .icon { color: #dc2626; }

  .tag {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 12px;
    font-weight: 500;
  }

  .tag.auto {
    background: #d1fae5;
    color: #065f46;
  }

  .tag.ai {
    background: #dbeafe;
    color: #1e40af;
  }

  .status-details {
    font-size: 13px;
  }

  .status-details .matched { color: #059669; }
  .status-details .missing { color: #dc2626; }
  .status-details .extra { color: #6b7280; }

  .ai-mapping {
    padding: 16px;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .ai-mapping h4 {
    margin: 0 0 12px 0;
    font-size: 14px;
  }

  .ai-controls {
    display: flex;
    gap: 8px;
  }

  .ai-controls input {
    flex: 1;
    padding: 8px 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
  }

  .ai-controls button {
    padding: 8px 16px;
    background: #3b82f6;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
  }

  .ai-controls button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .ai-unavailable {
    color: #6b7280;
    font-size: 13px;
    margin: 0;
  }

  .data-section {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    overflow: hidden;
  }

  .data-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: #f9fafb;
    border-bottom: 1px solid #e5e7eb;
  }

  .stats {
    display: flex;
    gap: 12px;
  }

  .stat {
    font-size: 13px;
    font-weight: 500;
    padding: 4px 12px;
    border-radius: 16px;
  }

  .stat.valid {
    background: #d1fae5;
    color: #065f46;
  }

  .stat.error {
    background: #fee2e2;
    color: #991b1b;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .actions button {
    padding: 6px 12px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 13px;
  }

  .btn-valid {
    background: #10b981;
    color: white;
  }

  .btn-error {
    background: #ef4444;
    color: white;
  }

  .actions button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .tabs {
    display: flex;
    border-bottom: 1px solid #e5e7eb;
  }

  .tabs button {
    padding: 12px 20px;
    border: none;
    background: none;
    cursor: pointer;
    font-size: 14px;
    color: #6b7280;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }

  .tabs button.active {
    color: #3b82f6;
    border-bottom-color: #3b82f6;
  }

  .table-container {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  th, td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid #e5e7eb;
  }

  th {
    background: #f9fafb;
    font-weight: 600;
    color: #374151;
  }

  .row-num {
    width: 60px;
    color: #9ca3af;
    font-family: monospace;
  }

  .error-row {
    background: #fef2f2;
  }

  .error-row:hover {
    background: #fee2e2;
  }

  .error-icon {
    color: #ef4444;
    margin-left: 4px;
  }

  .cell-error input {
    border-color: #ef4444;
    background: #fef2f2;
  }

  td input {
    width: 100%;
    padding: 4px 8px;
    border: 1px solid #e5e7eb;
    border-radius: 4px;
    font-size: 13px;
  }

  td input:focus {
    outline: none;
    border-color: #3b82f6;
    box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
  }

  .pagination {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: #f9fafb;
    border-top: 1px solid #e5e7eb;
    font-size: 13px;
    color: #6b7280;
  }

  .page-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .page-controls button {
    padding: 6px 12px;
    border: 1px solid #d1d5db;
    background: white;
    border-radius: 4px;
    cursor: pointer;
  }

  .page-controls button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
