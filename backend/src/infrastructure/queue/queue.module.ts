import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import {
  NotificationsProcessor,
  QUEUE_NOTIFICATIONS,
} from './notifications.processor';
import {
  MaintenanceProcessor,
  QUEUE_MAINTENANCE,
} from './maintenance.processor';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: QUEUE_NOTIFICATIONS },
      { name: QUEUE_MAINTENANCE },
    ),
  ],
  providers: [NotificationsProcessor, MaintenanceProcessor],
  exports: [BullModule],
})
export class QueueModule {}
