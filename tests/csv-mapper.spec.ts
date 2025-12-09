import { test, expect, Page } from '@playwright/test';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEMO_PATH = `file://${path.resolve(__dirname, '../demo/index.html')}`;

// Helper function to navigate to demo page
async function navigateToDemo(page: Page) {
  await page.goto(DEMO_PATH);
  await page.waitForSelector('#root');
  // Wait for React to render
  await page.waitForSelector('text=CSV Mapper');
}

// Helper to upload a CSV file
async function uploadCSV(page: Page, filename: string) {
  const filePath = path.resolve(__dirname, `fixtures/${filename}`);
  const fileInput = page.locator('#csv-input');
  await fileInput.setInputFiles(filePath);
}

// Helper to switch tabs in main navigation
async function switchToTab(page: Page, tabName: 'Schema Builder' | 'Importer' | 'Split View') {
  await page.getByRole('button', { name: tabName }).click();
}

// Helper to add default columns to the schema (since schema starts empty)
async function addDefaultColumns(page: Page) {
  // Add first_name column
  await page.getByRole('button', { name: 'Add Column' }).click();
  let inputs = page.locator('input[placeholder="column_name"]');
  await inputs.last().fill('first_name');
  await page.locator('input[type="checkbox"]').last().check();

  // Add last_name column
  await page.getByRole('button', { name: 'Add Column' }).click();
  inputs = page.locator('input[placeholder="column_name"]');
  await inputs.last().fill('last_name');
  await page.locator('input[type="checkbox"]').last().check();

  // Add email column
  await page.getByRole('button', { name: 'Add Column' }).click();
  inputs = page.locator('input[placeholder="column_name"]');
  await inputs.last().fill('email');
  // Change format to email
  await page.locator('select').last().selectOption('email');
  await page.locator('input[type="checkbox"]').last().check();

  // Wait for schema to update - use more specific selector (Badge component)
  await expect(page.getByText('3 columns', { exact: true })).toBeVisible();
}

// ===========================================
// SCHEMA BUILDER TESTS
// ===========================================
test.describe('Schema Builder', () => {
  test.beforeEach(async ({ page }) => {
    await navigateToDemo(page);
    await switchToTab(page, 'Schema Builder');
  });

  test('starts with empty schema', async ({ page }) => {
    // Schema starts empty, showing 0 columns
    await expect(page.locator('text=0 columns')).toBeVisible();
  });

  test('can add a new column', async ({ page }) => {
    // Start with empty schema
    await expect(page.locator('text=0 columns')).toBeVisible();
    await page.getByRole('button', { name: 'Add Column' }).click();

    // Fill in the column name
    const inputs = page.locator('input[placeholder="column_name"]');
    const lastInput = inputs.last();
    await lastInput.fill('new_column');

    // Wait for the badge to update
    await expect(page.locator('text=1 column')).toBeVisible({ timeout: 10000 });
  });

  test('can remove a column', async ({ page }) => {
    // Add columns first
    await addDefaultColumns(page);
    // Click the first trash button
    await page.locator('.text-red-500').first().click();
    await expect(page.locator('text=2 columns')).toBeVisible();
  });

  test('can change column format', async ({ page }) => {
    // Add a column first
    await page.getByRole('button', { name: 'Add Column' }).click();
    const inputs = page.locator('input[placeholder="column_name"]');
    await inputs.last().fill('test_column');

    // Change format to number
    const formatSelect = page.locator('select').first();
    await formatSelect.selectOption('number');

    // Verify the JSON output contains the new format
    const jsonOutput = page.locator('pre');
    await expect(jsonOutput).toContainText('"format": "number"');
  });

  test('can toggle mandatory checkbox', async ({ page }) => {
    // Add a column first
    await page.getByRole('button', { name: 'Add Column' }).click();
    const inputs = page.locator('input[placeholder="column_name"]');
    await inputs.last().fill('test_column');

    // Check and then uncheck the mandatory checkbox
    const checkbox = page.locator('input[type="checkbox"]').first();
    await checkbox.check();
    await checkbox.uncheck();

    // Verify JSON reflects the change
    const jsonOutput = page.locator('pre');
    await expect(jsonOutput).toContainText('"mandatory": false');
  });

  test('can update schema name', async ({ page }) => {
    const schemaNameInput = page.locator('input[placeholder="my_schema"]');
    await schemaNameInput.fill('test_schema');

    const jsonOutput = page.locator('pre');
    await expect(jsonOutput).toContainText('"name": "test_schema"');
  });

  test('can copy schema to clipboard', async ({ page }) => {
    // Grant clipboard permissions
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible();
  });

  test('generates valid JSON schema', async ({ page }) => {
    // Add a column first
    await page.getByRole('button', { name: 'Add Column' }).click();
    const inputs = page.locator('input[placeholder="column_name"]');
    await inputs.last().fill('test_column');

    const jsonOutput = page.locator('pre');
    const jsonText = await jsonOutput.textContent();

    // Verify it's valid JSON
    expect(() => JSON.parse(jsonText || '')).not.toThrow();

    // Verify schema structure
    const schema = JSON.parse(jsonText || '');
    expect(schema.$schema).toBe('csv-import-schema/v1');
    expect(schema.columns).toBeInstanceOf(Array);
    expect(schema.columns.length).toBeGreaterThan(0);
  });
});

// ===========================================
// CSV IMPORTER - AUTO MAPPING TESTS
// ===========================================
test.describe('CSV Importer - Auto Mapping', () => {
  test.beforeEach(async ({ page }) => {
    await navigateToDemo(page);
    // Use Split View so we can add columns in Schema Builder
    await switchToTab(page, 'Split View');
    // Add default columns before testing
    await addDefaultColumns(page);
  });

  test('shows schema preview badges', async ({ page }) => {
    // Should show schema column badges in the importer section (Badge components, not select options)
    await expect(page.locator('.rounded-full:has-text("first_name")')).toBeVisible();
    await expect(page.locator('.rounded-full:has-text("last_name")')).toBeVisible();
    await expect(page.locator('.rounded-full:has-text("email")')).toBeVisible();
  });

  test('auto-maps matching columns without AI', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    // Should show perfect match message
    await expect(page.locator('text=Perfect column match')).toBeVisible();
    await expect(page.locator('text=No AI needed')).toBeVisible();

    // Should show auto-mapped badge
    await expect(page.getByText('Auto', { exact: true })).toBeVisible();

    // Should show valid rows count
    await expect(page.locator('text=3 valid')).toBeVisible();
  });

  test('displays file info after upload', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    // Should show filename and row count
    await expect(page.locator('text=sample-valid.csv')).toBeVisible();
    await expect(page.locator('text=3 rows')).toBeVisible();
  });

  test('shows column mapping details', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    // Should show mapping arrows for each column (in Column Mapping section, not select options)
    await expect(page.locator('text=Column Mapping')).toBeVisible();
    // Perfect match means all columns mapped successfully
    await expect(page.locator('text=Perfect column match')).toBeVisible();
  });

  test('automatically switches to transformed tab', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    // Should switch to transformed tab
    await expect(page.getByRole('button', { name: /Transformed/ })).toHaveClass(/bg-white/);
  });

  test('shows validation errors for invalid data', async ({ page }) => {
    await uploadCSV(page, 'sample-invalid.csv');

    // Should show error count
    await expect(page.locator('text=/\\d+ errors/')).toBeVisible();

    // Error rows should be highlighted
    await expect(page.locator('.error-row').first()).toBeVisible();
  });

  test('can edit cells inline', async ({ page }) => {
    await uploadCSV(page, 'sample-invalid.csv');

    // Find an error cell and edit it
    const errorCell = page.locator('input.border-red-400').first();
    await errorCell.click();
    await errorCell.fill('valid@email.com');

    // Trigger blur to validate
    await page.keyboard.press('Tab');

    // Cell should no longer have error styling (may take a moment)
    await page.waitForTimeout(500);
  });

  test('can switch between source and transformed tabs', async ({ page }) => {
    // Upload valid file
    await uploadCSV(page, 'sample-valid.csv');

    // Should auto-switch to transformed tab, verify transformed data is visible
    await expect(page.getByRole('button', { name: /Transformed/ })).toBeVisible();

    // Switch to source tab
    await page.getByRole('button', { name: /Source/ }).click();

    // Verify the source tab is now active - check table headers are from source
    await expect(page.locator('th:has-text("first_name")').first()).toBeVisible();
  });
});

// ===========================================
// CSV IMPORTER - AI MAPPING TESTS
// ===========================================
test.describe('CSV Importer - AI Mapping', () => {
  test.beforeEach(async ({ page }) => {
    await navigateToDemo(page);
    // Use Split View so we can add columns in Schema Builder
    await switchToTab(page, 'Split View');
    // Add default columns before testing
    await addDefaultColumns(page);
  });

  test('shows AI mapping section when columns do not match', async ({ page }) => {
    await uploadCSV(page, 'sample-needs-ai.csv');

    // Should show partial/no match message
    await expect(page.locator('text=No matching columns')).toBeVisible();

    // Should show AI mapping section
    await expect(page.locator('text=AI Column Mapping')).toBeVisible();
    await expect(page.locator('input[placeholder="sk-..."]')).toBeVisible();
  });

  test('shows missing columns indicator', async ({ page }) => {
    await uploadCSV(page, 'sample-needs-ai.csv');

    // Should show which columns are missing
    await expect(page.locator('text=Missing:')).toBeVisible();
  });

  test('shows extra source columns indicator', async ({ page }) => {
    await uploadCSV(page, 'sample-needs-ai.csv');

    // Should show extra columns from source
    await expect(page.locator('text=Extra source columns:')).toBeVisible();
  });

  test('Run AI Mapping button requires API key', async ({ page }) => {
    await uploadCSV(page, 'sample-needs-ai.csv');

    // Button should be disabled without API key
    const aiButton = page.getByRole('button', { name: 'Run AI Mapping' });
    await expect(aiButton).toBeDisabled();

    // Enter API key
    await page.locator('input[placeholder="sk-..."]').fill('sk-test-key');

    // Button should now be enabled
    await expect(aiButton).toBeEnabled();
  });

  // This test uses the real OpenAI API key from environment
  test('successfully maps columns with OpenAI', async ({ page }) => {
    const apiKey = process.env.OPENAI_SECRET_KEY;
    test.skip(!apiKey, 'OPENAI_SECRET_KEY not set');

    await uploadCSV(page, 'sample-needs-ai.csv');

    // Enter API key
    await page.locator('input[placeholder="sk-..."]').fill(apiKey!);

    // Add a hint
    await page.locator('input[placeholder*="fname"]').fill('fname=first_name, lname=last_name, mail=email');

    // Click AI mapping button
    await page.getByRole('button', { name: 'Run AI Mapping' }).click();

    // Wait for AI response (may take a few seconds)
    await expect(page.locator('text=Mapping with AI')).toBeVisible();

    // Wait for mapping to complete - look for the AI badge in mapping display (not select option)
    await expect(page.locator('.rounded-full:has-text("AI")')).toBeVisible({ timeout: 30000 });

    // Should show mapping results
    await expect(page.locator('text=Column Mapping')).toBeVisible();

    // Should show valid rows after mapping
    await expect(page.locator('text=3 valid')).toBeVisible({ timeout: 5000 });
  });

  test('handles invalid API key gracefully', async ({ page }) => {
    await uploadCSV(page, 'sample-needs-ai.csv');

    // Enter invalid API key
    await page.locator('input[placeholder="sk-..."]').fill('sk-invalid-key');

    // Listen for alert dialog
    page.on('dialog', async dialog => {
      expect(dialog.message()).toContain('Error');
      await dialog.accept();
    });

    // Click AI mapping button
    await page.getByRole('button', { name: 'Run AI Mapping' }).click();

    // Wait for error (should show alert)
    await page.waitForTimeout(5000);
  });
});

// ===========================================
// EXPORT TESTS
// ===========================================
test.describe('Export Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await navigateToDemo(page);
    // Use Split View so we can add columns in Schema Builder
    await switchToTab(page, 'Split View');
    // Add default columns before testing
    await addDefaultColumns(page);
  });

  test('download valid rows button appears after upload', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    await expect(page.getByRole('button', { name: /Valid \(3\)/ })).toBeVisible();
  });

  test('download errors button appears for invalid data', async ({ page }) => {
    await uploadCSV(page, 'sample-invalid.csv');

    await expect(page.getByRole('button', { name: /Errors/ })).toBeVisible();
  });

  test('can trigger download of valid rows', async ({ page }) => {
    await uploadCSV(page, 'sample-valid.csv');

    // Set up download listener
    const downloadPromise = page.waitForEvent('download');

    await page.getByRole('button', { name: /Valid \(3\)/ }).click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('import_valid.csv');
  });

  test('can trigger download of error rows', async ({ page }) => {
    await uploadCSV(page, 'sample-invalid.csv');

    // Set up download listener
    const downloadPromise = page.waitForEvent('download');

    await page.getByRole('button', { name: /Errors/ }).click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('errors_original.csv');
  });
});

// ===========================================
// SPLIT VIEW TESTS
// ===========================================
test.describe('Split View', () => {
  test('displays both Schema Builder and Importer', async ({ page }) => {
    await navigateToDemo(page);
    await switchToTab(page, 'Split View');

    // Both components should be visible
    await expect(page.locator('text=Schema Builder').first()).toBeVisible();
    await expect(page.locator('text=CSV Importer').first()).toBeVisible();
  });

  test('schema changes reflect in importer', async ({ page }) => {
    await navigateToDemo(page);
    await switchToTab(page, 'Split View');

    // Add a new column in schema builder
    await page.getByRole('button', { name: 'Add Column' }).click();

    // Fill in the new column name
    const inputs = page.locator('input[placeholder="column_name"]');
    const lastInput = inputs.last();
    await lastInput.fill('phone_number');

    // The importer should show the new column in preview
    await expect(page.locator('text=phone_number').last()).toBeVisible();
  });
});

// ===========================================
// PAGINATION TESTS
// ===========================================
test.describe('Pagination', () => {
  test('shows pagination for data with more than 10 rows', async ({ page }) => {
    await navigateToDemo(page);
    // Use Split View so we can add columns in Schema Builder
    await switchToTab(page, 'Split View');
    // Add default columns before testing
    await addDefaultColumns(page);

    // Create a CSV with more than 10 rows dynamically
    const rows = ['first_name,last_name,email'];
    for (let i = 1; i <= 15; i++) {
      rows.push(`User${i},Last${i},user${i}@example.com`);
    }

    // Upload via file input with dynamic content
    const fileContent = rows.join('\n');
    const buffer = Buffer.from(fileContent, 'utf-8');

    await page.locator('#csv-input').setInputFiles({
      name: 'large-file.csv',
      mimeType: 'text/csv',
      buffer: buffer
    });

    // Should show pagination controls
    await expect(page.locator('text=1/2')).toBeVisible();

    // Should be able to navigate pages
    await page.locator('button:has-text("")').filter({ has: page.locator('svg[viewBox="0 0 24 24"]') }).last().click();
  });
});

// ===========================================
// DRAG AND DROP TESTS
// ===========================================
test.describe('Drag and Drop', () => {
  test('drop zone is visible and clickable', async ({ page }) => {
    await navigateToDemo(page);
    // Use Split View so we can add columns in Schema Builder
    await switchToTab(page, 'Split View');
    // Add default columns before testing
    await addDefaultColumns(page);

    const dropZone = page.locator('.border-dashed').last();

    // Verify drop zone is visible
    await expect(dropZone).toBeVisible();

    // Verify it contains the expected text
    await expect(dropZone).toContainText('Drop CSV file here');

    // Verify clicking opens file dialog (by checking input exists)
    await expect(page.locator('#csv-input')).toBeAttached();
  });
});

// ===========================================
// SCHEMA INFERENCE PANEL TESTS
// ===========================================
test.describe('Schema Inference Panel', () => {
  test('shows Infer from CSV button in Schema Builder', async ({ page }) => {
    await navigateToDemo(page);

    // Verify the Infer from CSV button is visible
    const inferButton = page.locator('button:has-text("Infer from CSV")');
    await expect(inferButton).toBeVisible();

    // Verify it has the Brain icon styling
    await expect(inferButton).toHaveClass(/from-purple-600/);
  });

  test('opens inference panel when button clicked', async ({ page }) => {
    await navigateToDemo(page);

    // Click the Infer from CSV button
    await page.click('button:has-text("Infer from CSV")');

    // Verify panel opens
    const panel = page.locator('text=AI Schema Inference');
    await expect(panel).toBeVisible();

    // Verify close button exists
    const closeButton = page.locator('.absolute.right-0 button').first();
    await expect(closeButton).toBeVisible();
  });

  test('can close inference panel with X button', async ({ page }) => {
    await navigateToDemo(page);

    // Open the panel
    await page.click('button:has-text("Infer from CSV")');
    await expect(page.locator('text=AI Schema Inference')).toBeVisible();

    // Click the close button (X) in the panel header - it's a button inside the gradient header
    const closeButton = page.locator('.from-purple-600 button').first();
    await closeButton.click();

    // Panel should be closed
    await expect(page.locator('.fixed.inset-0.z-50')).not.toBeVisible();
  });

  test('can close inference panel by clicking backdrop', async ({ page }) => {
    await navigateToDemo(page);

    // Open the panel
    await page.click('button:has-text("Infer from CSV")');
    await expect(page.locator('text=AI Schema Inference')).toBeVisible();

    // Click the backdrop (the dark overlay)
    await page.click('.bg-black\\/50');

    // Panel should be closed
    await expect(page.locator('.fixed.inset-0.z-50')).not.toBeVisible();
  });

  test('shows file upload area in panel', async ({ page }) => {
    await navigateToDemo(page);

    // Open the panel
    await page.click('button:has-text("Infer from CSV")');

    // Verify file upload section
    await expect(page.locator('text=Upload a sample CSV file')).toBeVisible();
    await expect(page.locator('text=Click to upload CSV')).toBeVisible();
  });

  test('shows API key field when no key is set', async ({ page }) => {
    await navigateToDemo(page);

    // Open the panel
    await page.click('button:has-text("Infer from CSV")');

    // API key field should be visible
    await expect(page.locator('text=OpenAI API Key Required')).toBeVisible();
  });
});
