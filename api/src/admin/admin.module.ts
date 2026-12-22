import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminController } from './admin.controller';
import { PublicAppController } from './public_app.controller';
import { AdminService } from './admin.service';
import { User } from '../database/entities/user.entity';
import { UserProfile } from '../database/entities/profile.entity';
import { AuditBlock } from '../database/entities/audit_block.entity';
import { FeedbackItem } from '../database/entities/feedback_item.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserProfile,
      AuditBlock,
      FeedbackItem,
      AppConfigEntity,
    ]),
    DatabaseModule,
  ],
  controllers: [AdminController, PublicAppController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
