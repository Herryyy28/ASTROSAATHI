import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { PublicAppController } from './public_app.controller';
import { AiOpsController } from './ai_ops.controller';
import { AdminService } from './admin.service';
import { AiOpsService } from './ai_ops.service';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';
import { AuditBlock } from '../database/entities/audit_block.entity';
import { FeedbackItem } from '../database/entities/feedback_item.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { FestivalItem } from '../database/entities/festival_item.entity';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { ContentReport } from '../database/entities/content_report.entity';
import { AstroMessage } from '../database/entities/astro_message.entity';
import { KnowledgeChunk } from '../database/entities/knowledge_chunk.entity';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserProfile,
      AuditBlock,
      FeedbackItem,
      AppConfigEntity,
      FestivalItem,
      SubscriptionOrder,
      ContentReport,
      AstroMessage,
      KnowledgeChunk,
    ]),
    DatabaseModule,
  ],
  controllers: [AdminController, PublicAppController, AiOpsController],
  providers: [AdminService, AiOpsService],
  exports: [AdminService, AiOpsService],
})
export class AdminModule {}
