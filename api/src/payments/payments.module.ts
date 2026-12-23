import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { DatabaseModule } from '../database/database.module';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { AppConfigEntity } from '../database/entities/app_config.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([SubscriptionOrder, AppConfigEntity]),
    DatabaseModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
