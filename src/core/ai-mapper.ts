import type {
  Schema,
  ColumnMapping,
  AIProviderConfig,
} from './types';

/**
 * Error thrown when AI mapping fails
 */
export class AIMappingError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'AIMappingError';
  }
}

/**
 * Schema column info for prompt building (simplified type for backend use)
 */
export interface SchemaColumnInfo {
  name: string;
  format: string;
  mandatory?: boolean;
  description?: string;
}

/**
 * Build the prompt for AI column mapping
 * Exported for use by backend integrations that handle AI calls server-side
 *
 * @param sourceColumns - Column names from source CSV
 * @param sampleData - Sample rows for context (recommended: 3-5 rows)
 * @param schema - Target schema (full Schema object or just array of columns)
 * @param hints - Optional user hints for mapping
 */
export function buildMappingPrompt(
  sourceColumns: string[],
  sampleData: Record<string, unknown>[],
  schema: Schema | SchemaColumnInfo[],
  hints?: string
): string {
  // Support both full Schema and array of columns
  const columns = Array.isArray(schema) ? schema : schema.columns;
  const schemaInfo = columns.map((c) => ({
    name: c.name,
    format: c.format,
    mandatory: c.mandatory,
    description: c.description,
  }));

  return `You are a CSV column mapping expert. Your task is to map source CSV columns to a target schema.

SOURCE COLUMNS: ${JSON.stringify(sourceColumns)}

SAMPLE DATA (first ${sampleData.length} rows):
${JSON.stringify(sampleData, null, 2)}

TARGET SCHEMA:
${JSON.stringify(schemaInfo, null, 2)}

${hints ? `USER HINTS: ${hints}` : ''}

INSTRUCTIONS:
1. Analyze the source column names and sample data
2. Match each source column to the most appropriate target column
3. Consider semantic meaning, not just exact name matches
4. If a source column doesn't match any target, map it to null
5. Each target column can only be mapped once

Respond with ONLY valid JSON in this exact format:
{"mapping": {"source_column_name": "target_column_name_or_null"}}`;
}

/**
 * Parse AI response to extract mapping
 * Exported for use by backend integrations that handle AI calls server-side
 */
export function parseAIResponse(content: string): ColumnMapping {
  // Try to extract JSON from response
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not find JSON in AI response');
  }

  const parsed = JSON.parse(jsonMatch[0]);
  const mapping = parsed.mapping || parsed;

  // Validate mapping structure
  if (typeof mapping !== 'object' || mapping === null) {
    throw new Error('Invalid mapping structure in AI response');
  }

  return mapping as ColumnMapping;
}

/**
 * Call OpenAI API for column mapping
 */
async function callOpenAI(
  prompt: string,
  config: AIProviderConfig
): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new AIMappingError(
      error.error?.message || `OpenAI API error: ${response.status}`,
      'openai',
      error
    );
  }

  const result = await response.json();
  return result.choices[0].message.content;
}

/**
 * Call Anthropic API for column mapping
 */
async function callAnthropic(
  prompt: string,
  config: AIProviderConfig
): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.model || 'claude-3-haiku-20240307',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new AIMappingError(
      error.error?.message || `Anthropic API error: ${response.status}`,
      'anthropic',
      error
    );
  }

  const result = await response.json();
  return result.content[0].text;
}

/**
 * Call custom endpoint for column mapping
 */
async function callCustomEndpoint(
  prompt: string,
  config: AIProviderConfig
): Promise<string> {
  if (!config.endpoint) {
    throw new AIMappingError('Custom endpoint URL is required', 'custom');
  }

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      prompt,
      model: config.model,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new AIMappingError(
      error.message || `Custom API error: ${response.status}`,
      'custom',
      error
    );
  }

  const result = await response.json();
  // Expect response in format { content: "..." } or { text: "..." } or { response: "..." }
  return result.content || result.text || result.response || JSON.stringify(result);
}

/**
 * Call structured endpoint that directly returns the mapping
 * This is for backend APIs that handle the AI call server-side
 */
async function callStructuredEndpoint(
  sourceColumns: string[],
  sampleData: Record<string, unknown>[],
  schema: Schema,
  config: AIProviderConfig,
  hints?: string
): Promise<ColumnMapping> {
  if (!config.endpoint) {
    throw new AIMappingError('Structured endpoint URL is required', 'structured');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.apiKey}`,
    ...config.headers,
  };

  const schemaInfo = schema.columns.map((c) => ({
    name: c.name,
    format: c.format,
    mandatory: c.mandatory,
    description: c.description,
  }));

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sourceColumns,
      sampleData,
      schema: schemaInfo,
      hints,
      model: config.model,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new AIMappingError(
      error.message || `Structured API error: ${response.status}`,
      'structured',
      error
    );
  }

  const result = await response.json();

  // Expect response in format { mapping: {...} }
  const mapping = result.mapping || result;

  if (typeof mapping !== 'object' || mapping === null) {
    throw new AIMappingError('Invalid mapping structure in API response', 'structured');
  }

  return mapping as ColumnMapping;
}

/**
 * Use AI to map source columns to target schema
 *
 * @param sourceColumns - Column names from source CSV
 * @param sampleData - Sample rows for context (recommended: 3-5 rows)
 * @param schema - Target schema
 * @param config - AI provider configuration
 * @param hints - Optional user hints for mapping
 * @returns Column mapping from AI
 */
export async function aiMapColumns(
  sourceColumns: string[],
  sampleData: Record<string, unknown>[],
  schema: Schema,
  config: AIProviderConfig,
  hints?: string
): Promise<ColumnMapping> {
  // For structured provider, call the endpoint directly
  if (config.provider === 'structured') {
    return callStructuredEndpoint(sourceColumns, sampleData, schema, config, hints);
  }

  // Build prompt for other providers
  const prompt = buildMappingPrompt(sourceColumns, sampleData, schema, hints);

  // Call appropriate provider
  let responseContent: string;

  switch (config.provider) {
    case 'openai':
      responseContent = await callOpenAI(prompt, config);
      break;
    case 'anthropic':
      responseContent = await callAnthropic(prompt, config);
      break;
    case 'custom':
      responseContent = await callCustomEndpoint(prompt, config);
      break;
    default:
      throw new AIMappingError(`Unknown AI provider: ${config.provider}`, config.provider);
  }

  // Parse response
  try {
    return parseAIResponse(responseContent);
  } catch (error) {
    throw new AIMappingError(
      `Failed to parse AI response: ${error instanceof Error ? error.message : 'Unknown error'}`,
      config.provider,
      error
    );
  }
}

/**
 * Check if AI mapping is available (has valid config)
 */
export function isAIMappingAvailable(config?: AIProviderConfig): boolean {
  if (!config) return false;
  if (!config.apiKey) return false;
  if (!config.provider) return false;
  if ((config.provider === 'custom' || config.provider === 'structured') && !config.endpoint) return false;
  return true;
}
