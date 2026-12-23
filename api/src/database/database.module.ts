import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from './entities/user.entity';
import { UserProfile } from './entities/profile.entity';
import { KnowledgeRashi } from './entities/knowledge_rashi.entity';
import { KnowledgeBhava } from './entities/knowledge_bhava.entity';
import { KnowledgeGraha } from './entities/knowledge_graha.entity';
import { BirthProfile } from './entities/birth_profile.entity';
import { AstroMessage } from './entities/astro_message.entity';
import { AstroConversation } from './entities/astro_conversation.entity';
import { AstroMemory } from './entities/astro_memory.entity';

import { AuditBlock } from './entities/audit_block.entity';
import { Reminder } from './entities/reminder.entity';
import { BlockchainService } from './services/blockchain.service';

import { KnowledgeBook } from './entities/knowledge_book.entity';
import { KnowledgeChunk } from './entities/knowledge_chunk.entity';
import { FeedbackItem } from './entities/feedback_item.entity';
import { AppConfigEntity } from './entities/app_config.entity';
import { FestivalItem } from './entities/festival_item.entity';
import { SubscriptionOrder } from './entities/subscription_order.entity';
import { ContentReport } from './entities/content_report.entity';
import { PromoCode } from './entities/promo_code.entity';
import { ScheduledBanner } from './entities/scheduled_banner.entity';
import { NotificationCampaign } from './entities/notification_campaign.entity';

const ALL_ENTITIES = [
  User,
  UserProfile,
  KnowledgeRashi,
  KnowledgeBhava,
  KnowledgeGraha,
  BirthProfile,
  AstroMessage,
  AstroConversation,
  AstroMemory,
  AuditBlock,
  Reminder,
  KnowledgeBook,
  KnowledgeChunk,
  FeedbackItem,
  AppConfigEntity,
  FestivalItem,
  SubscriptionOrder,
  ContentReport,
  PromoCode,
  ScheduledBanner,
  NotificationCampaign,
];

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get<string>('NODE_ENV');
        const databaseUrl = configService.get<string>('DATABASE_URL');
        const dbHost = configService.get<string>('DB_HOST');
        const useSqlite = process.env.USE_SQLITE === 'true';
        const isLocal =
          useSqlite ||
          (!databaseUrl &&
            (nodeEnv === 'development' || nodeEnv === 'test' || !dbHost));

        console.log(
          `[DatabaseModule] NODE_ENV="${nodeEnv}", hasDatabaseUrl=${Boolean(databaseUrl)}, DB_HOST="${dbHost}", isLocal=${isLocal}`,
        );

        if (databaseUrl && !useSqlite) {
          const disableSsl = configService.get<string>('DATABASE_SSL') === 'false';
          const shouldSync =
            nodeEnv !== 'production' ||
            configService.get<string>('DB_SYNC') === 'true';
          return {
            type: 'postgres',
            url: databaseUrl,
            ssl: disableSsl ? false : { rejectUnauthorized: false },
            entities: ALL_ENTITIES,
            synchronize: shouldSync,
            retryAttempts: 5,
            retryDelay: 3000,
            extra: {
              max: 10,
              idleTimeoutMillis: 30000,
              connectionTimeoutMillis: 15000,
            },
          };
        }

        if (isLocal) {
          const fs = require('fs');
          const path = require('path');
          let sqliteDb = 'database.sqlite';
          if (process.env.SQLITE_DB_PATH) {
            sqliteDb = process.env.SQLITE_DB_PATH;
          } else {
            const cwdDb = path.resolve(process.cwd(), 'database.sqlite');
            const parentDb = path.resolve(process.cwd(), '../database.sqlite');
            if (fs.existsSync(cwdDb)) {
              sqliteDb = cwdDb;
            } else if (fs.existsSync(parentDb)) {
              sqliteDb = parentDb;
            }
          }

          return {
            type: 'sqlite',
            database: sqliteDb,
            entities: ALL_ENTITIES,
            synchronize: true,
          };
        }

        return {
          type: 'postgres',
          host: configService.get<string>('DB_HOST', 'localhost'),
          port: configService.get<number>('DB_PORT', 5432),
          username: configService.get<string>('DB_USERNAME', 'postgres'),
          password: configService.get<string>('DB_PASSWORD', 'postgres'),
          database: configService.get<string>('DB_DATABASE', 'astrosaathi'),
          entities: ALL_ENTITIES,
          synchronize: nodeEnv !== 'production',
        };
      },
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
  ],
  providers: [BlockchainService],
  exports: [TypeOrmModule, BlockchainService],
})
export class DatabaseModule { }
