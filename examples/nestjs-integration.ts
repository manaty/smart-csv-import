/**
 * NestJS Backend Integration Example
 *
 * This example shows how to create a backend endpoint that proxies AI column mapping
 * requests, keeping your OpenAI API key secure on the server.
 *
 * Install dependencies:
 *   npm install @manaty/smart-csv-import openai @nestjs/common @nestjs/swagger class-validator class-transformer
 */

import { Controller, Post, Body, UseGuards, HttpCode } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { buildMappingPrompt, parseAIResponse } from '@manaty/smart-csv-import';
import OpenAI from 'openai';

// ============================================================================
// DTOs (Data Transfer Objects)
// ============================================================================

class SchemaColumnDto {
  @IsString()
  name: string;

  @IsString()
  format: string;

  @IsOptional()
  mandatory?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}

class MapColumnsRequestDto {
  @IsArray()
  @IsString({ each: true })
  sourceColumns: string[];

  @IsArray()
  sampleData: Record<string, unknown>[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SchemaColumnDto)
  schema: SchemaColumnDto[];

  @IsOptional()
  @IsString()
  hints?: string;

  @IsOptional()
  @IsString()
  model?: string;
}

class MapColumnsResponseDto {
  mapping: Record<string, string | null>;
}

// ============================================================================
// Service
// ============================================================================

class CSVMappingService {
  private openai: OpenAI;

  constructor() {
    // Initialize OpenAI with your API key from environment
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async mapColumns(dto: MapColumnsRequestDto): Promise<MapColumnsResponseDto> {
    const { sourceColumns, sampleData, schema, hints, model } = dto;

    // Build the prompt using the library's centralized function
    // This ensures the prompt format stays consistent with the frontend
    const prompt = buildMappingPrompt(sourceColumns, sampleData, schema, hints);

    const response = await this.openai.chat.completions.create({
      model: model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2000,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from OpenAI');
    }

    // Parse the response using the library's centralized function
    const mapping = parseAIResponse(content);

    return { mapping };
  }
}

// ============================================================================
// Controller
// ============================================================================

@ApiTags('CSV Import')
@Controller('api/csv')
export class CSVMappingController {
  constructor(private readonly csvMappingService: CSVMappingService) {}

  @Post('map-columns')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Map CSV columns to schema using AI',
    description:
      'Uses OpenAI to intelligently map source CSV columns to target schema columns. ' +
      'The AI analyzes column names and sample data to suggest the best mapping.',
  })
  async mapColumns(
    @Body() dto: MapColumnsRequestDto,
  ): Promise<MapColumnsResponseDto> {
    return this.csvMappingService.mapColumns(dto);
  }
}

// ============================================================================
// Module
// ============================================================================

import { Module } from '@nestjs/common';

@Module({
  controllers: [CSVMappingController],
  providers: [CSVMappingService],
})
export class CSVMappingModule {}

// ============================================================================
// Usage with Express (alternative to NestJS)
// ============================================================================

/*
import express from 'express';
import { buildMappingPrompt, parseAIResponse } from '@manaty/smart-csv-import';
import OpenAI from 'openai';

const app = express();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.post('/api/csv/map-columns', express.json(), async (req, res) => {
  try {
    const { sourceColumns, sampleData, schema, hints, model } = req.body;

    const prompt = buildMappingPrompt(sourceColumns, sampleData, schema, hints);

    const response = await openai.chat.completions.create({
      model: model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
    });

    const mapping = parseAIResponse(response.choices[0].message.content);
    res.json({ mapping });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
*/
