import { Logger } from '@nestjs/common';
import { OnQueueError, OnQueueFailed, Process, Processor } from '@nestjs/bull';
import type { Job } from 'bull';

export const QUEUE_NOTIFICATIONS = 'sge-notifications';

export interface NotificationJobData {
  type: string;
  recipient?: string;
  payload?: Record<string, unknown>;
}

@Processor(QUEUE_NOTIFICATIONS)
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  @Process('dispatch')
  handleNotification(job: Job<NotificationJobData>) {
    const type = job.data?.type ?? 'unknown';
    this.logger.log(`Processando notificação job=${job.id} type=${type}`);
    return {
      processed: true,
      jobId: job.id,
      type,
    };
  }

  @OnQueueError()
  handleError(error: Error) {
    this.logger.warn(
      `Erro na fila ${QUEUE_NOTIFICATIONS}: ${error?.message ?? 'erro desconhecido'}`,
    );
  }

  @OnQueueFailed()
  handleFailed(job: Job, error: Error) {
    this.logger.error(
      `Falha no job=${job?.id ?? 'unknown'} da fila ${QUEUE_NOTIFICATIONS}: ${error?.message ?? 'erro desconhecido'}`,
    );
  }
}
