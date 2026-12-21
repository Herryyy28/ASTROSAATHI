import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { AiProvider, AiGenerationOptions, AiProviderResponse } from '../interfaces/ai-provider.interface';

@Injectable()
export class OpenAiProvider implements AiProvider {
  readonly name = 'OpenAiProvider';
  private readonly logger = new Logger(OpenAiProvider.name);
  private openai: OpenAI | null = null;
  private readonly defaultModel: string;
  private readonly defaultTimeoutMs: number = 15000; // 15 seconds timeout

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    this.defaultModel = this.configService.get<string>('OPENAI_MODEL') || 'gpt-4o';

    if (this.isValidApiKey(apiKey)) {
      this.openai = new OpenAI({
        apiKey,
        timeout: this.defaultTimeoutMs,
      });
      this.logger.log(`OpenAI Provider initialized with model: ${this.defaultModel}`);
    } else {
      this.logger.warn('OpenAI API key missing or unconfigured. Provider is marked as unavailable.');
    }
  }

  isAvailable(): boolean {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    return this.isValidApiKey(apiKey) && this.openai !== null;
  }

  async generateCompletion(
    systemPrompt: string,
    userPrompt: string,
    options?: AiGenerationOptions,
  ): Promise<AiProviderResponse> {
    if (!this.isAvailable()) {
      throw new Error('OpenAI Provider is unavailable: OPENAI_API_KEY is not configured on the server.');
    }

    const startTime = Date.now();
    const model = options?.model || this.defaultModel;
    const timeoutMs = options?.timeoutMs || this.defaultTimeoutMs;

    // Timeout controller
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      this.logger.log(`Calling OpenAI (${model}) with ${userPrompt.length} chars user prompt...`);

      const completion = await this.openai!.chat.completions.create(
        {
          model,
          temperature: options?.temperature ?? 0.3, // Lower temperature for faithful astrological grounding
          max_tokens: options?.maxTokens ?? 700,
          response_format: options?.responseFormat === 'text' ? undefined : { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        },
        { signal: controller.signal }
      );

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;
      const rawText = completion.choices[0]?.message?.content || '{}';

      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(rawText);
      } catch (_) {
        // Not JSON formatted
      }

      return {
        rawText,
        parsedJson,
        modelUsed: completion.model || model,
        promptTokens: completion.usage?.prompt_tokens,
        completionTokens: completion.usage?.completion_tokens,
        provider: this.name,
        latencyMs,
      };
    } catch (error: any) {
      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (error?.name === 'AbortError' || error?.code === 'ETIMEDOUT') {
        this.logger.error(`OpenAI request timed out after ${timeoutMs}ms`);
        throw new Error(`AI request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      }

      if (error?.status === 401) {
        this.logger.error('OpenAI authentication failed: Invalid API key.');
        throw new Error('Authentication failed with AI provider. Please verify server API key.');
      }

      if (error?.status === 429) {
        this.logger.error('OpenAI rate limit or quota exceeded.');
        throw new Error('AI rate limit or usage quota exceeded. Please try again shortly.');
      }

      this.logger.error(`OpenAI API error (${latencyMs}ms): ${error.message}`);
      throw new Error(`AI provider error: ${error.message || 'Unknown upstream provider error'}`);
    }
  }

  private isValidApiKey(key?: string): boolean {
    return Boolean(
      key &&
      key.trim().length > 10 &&
      key !== 'your_openai_api_key_here' &&
      !key.startsWith('placeholder')
    );
  }
}
