import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { ContextBuilder } from './context.builder';
import { AstrologyModule } from '../astrology/astrology.module';
import { CoreModule } from '../core/core.module';
import { KnowledgeRetrievalService } from './knowledge-retrieval.service';
import { forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KnowledgeRashi } from '../database/entities/knowledge_rashi.entity';
import { KnowledgeBhava } from '../database/entities/knowledge_bhava.entity';
import { KnowledgeGraha } from '../database/entities/knowledge_graha.entity';
import { KnowledgeBook } from '../database/entities/knowledge_book.entity';
import { KnowledgeChunk } from '../database/entities/knowledge_chunk.entity';
import { AstroConversation } from '../database/entities/astro_conversation.entity';
import { AstroMessage } from '../database/entities/astro_message.entity';
import { AstroMemory } from '../database/entities/astro_memory.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';

import { ProfilesModule } from '../profiles/profiles.module';
import { ChartGroundingService } from './chart-grounding.service';
import { KnowledgeIngestionService } from './knowledge/knowledge-ingestion.service';
import { EmbeddingService } from './knowledge/embedding.service';
import { AiMemoryService } from './memory/ai-memory.service';

@Module({
  imports: [
    ConfigModule,
    forwardRef(() => AstrologyModule),
    forwardRef(() => ProfilesModule),
    CoreModule,
    TypeOrmModule.forFeature([
      KnowledgeRashi,
      KnowledgeBhava,
      KnowledgeGraha,
      KnowledgeBook,
      KnowledgeChunk,
      AstroConversation,
      AstroMessage,
      AstroMemory,
      AppConfigEntity,
    ])
  ],
  controllers: [AiController],
  providers: [
    AiService,
    ContextBuilder,
    KnowledgeRetrievalService,
    KnowledgeIngestionService,
    ChartGroundingService,
    EmbeddingService,
    AiMemoryService,
  ],
  exports: [
    AiService,
    KnowledgeRetrievalService,
    KnowledgeIngestionService,
    ChartGroundingService,
    EmbeddingService,
    AiMemoryService,
  ],
})
export class AiModule {}

