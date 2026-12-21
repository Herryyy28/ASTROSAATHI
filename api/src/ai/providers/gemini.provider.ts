import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiProvider, AiGenerationOptions, AiProviderResponse } from '../interfaces/ai-provider.interface';

@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'GeminiProvider';
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly apiKey: string | null = null;
  private readonly defaultModel: string;
  private readonly defaultTimeoutMs: number = 20000;

  constructor(private configService: ConfigService) {
    const rawKey = this.configService.get<string>('GEMINI_API_KEY') || this.configService.get<string>('GOOGLE_API_KEY');
    this.defaultModel = this.configService.get<string>('GEMINI_MODEL') || 'gemini-1.5-flash';

    if (this.isValidApiKey(rawKey)) {
      this.apiKey = rawKey!.trim();
      this.logger.log(`Gemini Provider initialized with model: ${this.defaultModel}`);
    } else {
      this.logger.warn('Gemini API key missing or unconfigured. Provider is marked as unavailable.');
    }
  }

  isAvailable(): boolean {
    return this.apiKey !== null && this.isValidApiKey(this.apiKey);
  }

  async generateCompletion(
    systemPrompt: string,
    userPrompt: string,
    options?: AiGenerationOptions,
  ): Promise<AiProviderResponse> {
    if (!this.isAvailable()) {
      throw new Error('Gemini Provider is unavailable: GEMINI_API_KEY is not configured on the server.');
    }

    const startTime = Date.now();
    const model = options?.model || this.defaultModel;
    const timeoutMs = options?.timeoutMs || this.defaultTimeoutMs;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;

    const requestBody: any = {
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      generationConfig: {
        temperature: options?.temperature ?? 0.3,
        maxOutputTokens: options?.maxTokens ?? 1000,
      },
    };

    if (options?.responseFormat !== 'text') {
      requestBody.generationConfig.responseMimeType = 'application/json';
    }

    try {
      this.logger.log(`Calling Gemini API (${model}) with ${userPrompt.length} chars user prompt...`);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 400 && errorText.includes('API_KEY_INVALID')) {
          this.logger.error('Gemini authentication failed: Invalid API key.');
          throw new Error('Authentication failed with Gemini provider. Please verify server API key.');
        }
        if (response.status === 429) {
          this.logger.error('Gemini rate limit or quota exceeded.');
          throw new Error('AI rate limit or usage quota exceeded. Please try again shortly.');
        }
        this.logger.error(`Gemini API error HTTP ${response.status}: ${errorText}`);
        throw new Error(`Gemini API error (HTTP ${response.status}): ${errorText.slice(0, 200)}`);
      }

      const json = await response.json();
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(rawText);
      } catch (_) {
        // Text output or imperfect JSON
      }

      const usageMetadata = json.usageMetadata;

      return {
        rawText,
        parsedJson,
        modelUsed: model,
        promptTokens: usageMetadata?.promptTokenCount,
        completionTokens: usageMetadata?.candidatesTokenCount,
        provider: this.name,
        latencyMs,
      };
    } catch (error: any) {
      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (error?.name === 'AbortError') {
        this.logger.error(`Gemini request timed out after ${timeoutMs}ms`);
        throw new Error(`AI request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      }

      if (error?.message?.includes('Authentication failed') || error?.message?.includes('rate limit')) {
        throw error;
      }

      this.logger.error(`Gemini request failed (${latencyMs}ms): ${error.message}`);
      throw new Error(`Gemini provider error: ${error.message || 'Unknown upstream provider error'}`);
    }
  }

  private isValidApiKey(key?: string | null): boolean {
    return Boolean(
      key &&
      key.trim().length > 10 &&
      key !== 'your_gemini_api_key_here' &&
      !key.startsWith('placeholder')
    );
  }
}
