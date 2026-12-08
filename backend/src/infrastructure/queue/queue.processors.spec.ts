import type { Job } from 'bull';
import {
  NotificationJobData,
  NotificationsProcessor,
} from './notifications.processor';
import {
  MaintenanceJobData,
  MaintenanceProcessor,
} from './maintenance.processor';

describe('Queue Processors', () => {
  describe('NotificationsProcessor', () => {
    let processor: NotificationsProcessor;

    beforeEach(() => {
      processor = new NotificationsProcessor();
    });

    it('deve processar job de notificação e retornar metadados', () => {
      const job = {
        id: 'notif-1',
        data: { type: 'STOCK_ALERT', recipient: 'gestor@fortal.com' },
      } as unknown as Job<NotificationJobData>;

      const result = processor.handleNotification(job);

      expect(result).toEqual({
        processed: true,
        jobId: 'notif-1',
        type: 'STOCK_ALERT',
      });
    });

    it('deve tratar erro de fila e falha de job sem lançar exceção', () => {
      const job = { id: 'notif-2' } as unknown as Job;
      expect(() =>
        processor.handleError(new Error('Redis offline')),
      ).not.toThrow();
      expect(() =>
        processor.handleFailed(job, new Error('Job timeout')),
      ).not.toThrow();
    });
  });

  describe('MaintenanceProcessor', () => {
    let processor: MaintenanceProcessor;

    beforeEach(() => {
      processor = new MaintenanceProcessor();
    });

    it('deve processar job de manutenção e retornar metadados', () => {
      const job = {
        id: 'maint-1',
        data: { task: 'cleanup-expired-tokens' },
      } as unknown as Job<MaintenanceJobData>;

      const result = processor.handleMaintenance(job);

      expect(result).toEqual({
        processed: true,
        jobId: 'maint-1',
        task: 'cleanup-expired-tokens',
      });
    });

    it('deve tratar erro de fila e falha de job sem lançar exceção', () => {
      const job = { id: 'maint-2' } as unknown as Job;
      expect(() =>
        processor.handleError(new Error('Redis offline')),
      ).not.toThrow();
      expect(() =>
        processor.handleFailed(job, new Error('Job failed')),
      ).not.toThrow();
    });
  });
});
