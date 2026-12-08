import { Logger } from '@nestjs/common';
import { OnQueueError, OnQueueFailed, Process, Processor } from '@nestjs/bull';
import type { Job } from 'bull';

export const QUEUE_MAINTENANCE = 'sge-maintenance';

export interface MaintenanceJobData {
  task: string;
}

@Processor(QUEUE_MAINTENANCE)
export class MaintenanceProcessor {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  @Process('cleanup')
  handleMaintenance(job: Job<MaintenanceJobData>) {
    const task = job.data?.task ?? 'unknown';
    this.logger.log(`Executando manutenção job=${job.id} task=${task}`);
    return {
      processed: true,
      jobId: job.id,
      task,
    };
  }

  @OnQueueError()
  handleError(error: Error) {
    this.logger.warn(
      `Erro na fila ${QUEUE_MAINTENANCE}: ${error?.message ?? 'erro desconhecido'}`,
    );
  }

  @OnQueueFailed()
  handleFailed(job: Job, error: Error) {
    this.logger.error(
      `Falha no job=${job?.id ?? 'unknown'} da fila ${QUEUE_MAINTENANCE}: ${error?.message ?? 'erro desconhecido'}`,
    );
  }
}
