import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { PublicAppController } from './public_app.controller';
import { AiOpsController } from './ai_ops.controller';
import { GrowthOpsController } from './growth_ops.controller';
import { EphemerisAiController } from './ephemeris_ai.controller';
import { AdminService } from './admin.service';
import { AiOpsService } from './ai_ops.service';
import { GrowthOpsService } from './growth_ops.service';
import { EphemerisAiService } from './ephemeris_ai.service';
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
import { BirthProfile } from '../database/entities/birth_profile.entity';
import { PromoCode } from '../database/entities/promo_code.entity';
import { ScheduledBanner } from '../database/entities/scheduled_banner.entity';
import { NotificationCampaign } from '../database/entities/notification_campaign.entity';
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
      BirthProfile,
      PromoCode,
      ScheduledBanner,
      NotificationCampaign,
    ]),
    DatabaseModule,
  ],
  controllers: [AdminController, PublicAppController, AiOpsController, GrowthOpsController, EphemerisAiController],
  providers: [AdminService, AiOpsService, GrowthOpsService, EphemerisAiService],
  exports: [AdminService, AiOpsService, GrowthOpsService, EphemerisAiService],
})
export class AdminModule {}
