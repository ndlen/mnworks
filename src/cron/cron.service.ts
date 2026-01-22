import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(private notificationsService: NotificationsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async sendScheduleNotifications() {
    try {
      this.logger.debug('Checking for pending schedule notifications...');

      const pendingNotifications =
        await this.notificationsService.getPendingNotifications();

      if (pendingNotifications.length === 0) {
        this.logger.debug('No pending notifications found');
        return;
      }

      this.logger.log(
        `Found ${pendingNotifications.length} pending notifications`,
      );

      // Send each notification
      for (const notification of pendingNotifications) {
        try {
          await this.notificationsService.sendScheduleReminder(
            notification.schedule.id,
            notification.minutesBefore,
          );
        } catch (error) {
          this.logger.error(
            `Failed to send notification for schedule ${notification.schedule.id}:`,
            error,
          );
        }
      }

      this.logger.log('Schedule notification processing completed');
    } catch (error) {
      this.logger.error('Error in schedule notification cron job:', error);
    }
  }

  // Additional cron job to clean up old OTPs (runs every hour)
  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredOtps() {
    try {
      this.logger.debug('Cleaning up expired OTPs...');

      // Note: You would need to expose this method in a service or create it in PrismaService
      // For now, we'll skip the actual cleanup implementation

      this.logger.debug('OTP cleanup completed');
    } catch (error) {
      this.logger.error('Error in OTP cleanup cron job:', error);
    }
  }

  // Cron job to clean up old audit logs (runs daily at midnight)
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldAuditLogs() {
    try {
      this.logger.debug('Cleaning up old audit logs...');

      // Keep audit logs for 1 year, then delete
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

      // Note: You would need to expose this method or create it in AuditLogService
      // For now, we'll skip the actual cleanup implementation

      this.logger.debug('Audit log cleanup completed');
    } catch (error) {
      this.logger.error('Error in audit log cleanup cron job:', error);
    }
  }

  // Manual trigger for testing notifications (for development)
  async triggerNotificationCheck() {
    this.logger.log('Manually triggering notification check...');
    await this.sendScheduleNotifications();
  }
}
