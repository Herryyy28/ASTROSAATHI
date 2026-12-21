export interface AiGenerationOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  responseFormat?: 'json_object' | 'text';
  language?: 'en' | 'hi' | 'gu';
  userId?: string;
}

export interface AiProviderResponse {
  rawText: string;
  parsedJson?: any;
  modelUsed: string;
  promptTokens?: number;
  completionTokens?: number;
  provider: string;
  latencyMs: number;
}

export interface AiProvider {
  readonly name: string;
  isAvailable(): boolean;
  generateCompletion(
    systemPrompt: string,
    userPrompt: string,
    options?: AiGenerationOptions,
  ): Promise<AiProviderResponse>;
}
