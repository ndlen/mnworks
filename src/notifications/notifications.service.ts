import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import * as admin from 'firebase-admin';
import { RegisterDeviceDto, SendNotificationDto } from './dto';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseApp: admin.app.App;

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {
    this.initializeFirebase();
  }

  private initializeFirebase() {
    try {
      const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
      const privateKey = this.configService.get<string>('FIREBASE_PRIVATE_KEY');
      const clientEmail = this.configService.get<string>(
        'FIREBASE_CLIENT_EMAIL',
      );

      if (!projectId || !privateKey || !clientEmail) {
        this.logger.warn(
          'Firebase credentials not configured. Notifications will be disabled.',
        );
        return;
      }

      const serviceAccount = {
        projectId,
        privateKey: privateKey.replace(/\\n/g, '\n'),
        clientEmail,
      };

      this.firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(
          serviceAccount as admin.ServiceAccount,
        ),
      });

      this.logger.log('Firebase initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Firebase:', error);
    }
  }

  async registerDevice(userId: string, registerDeviceDto: RegisterDeviceDto) {
    const { fcmToken } = registerDeviceDto;

    // Check if token already exists for any user
    const existingDevice = await this.prisma.userDevice.findUnique({
      where: { fcmToken },
    });

    if (existingDevice) {
      // Update to current user if different
      if (existingDevice.userId !== userId) {
        return this.prisma.userDevice.update({
          where: { fcmToken },
          data: { userId },
        });
      }
      return existingDevice;
    }

    // Create new device registration
    return this.prisma.userDevice.create({
      data: {
        userId,
        fcmToken,
      },
    });
  }

  async unregisterDevice(userId: string, fcmToken: string) {
    const device = await this.prisma.userDevice.findFirst({
      where: {
        userId,
        fcmToken,
      },
    });

    if (!device) {
      return { message: 'Device not found or already unregistered' };
    }

    await this.prisma.userDevice.delete({
      where: { id: device.id },
    });

    return { message: 'Device unregistered successfully' };
  }

  async getUserDevices(userId: string) {
    return this.prisma.userDevice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async sendNotification(sendNotificationDto: SendNotificationDto) {
    const { userIds, title, body, data } = sendNotificationDto;

    if (!this.firebaseApp) {
      this.logger.warn('Firebase not initialized. Cannot send notification.');
      return { message: 'Notifications not configured' };
    }

    // Get FCM tokens for specified users
    const userDevices = await this.prisma.userDevice.findMany({
      where: {
        userId: { in: userIds },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            isActive: true,
          },
        },
      },
    });

    // Filter active users and get their tokens
    const fcmTokens = userDevices
      .filter((device) => device.user.isActive)
      .map((device) => device.fcmToken);

    if (fcmTokens.length === 0) {
      this.logger.warn('No valid FCM tokens found for notification');
      return { message: 'No devices to send notification to' };
    }

    try {
      const message: admin.messaging.MulticastMessage = {
        tokens: fcmTokens,
        notification: {
          title,
          body,
        },
        data: data || {},
        android: {
          priority: 'high',
          notification: {
            priority: 'high',
            defaultSound: true,
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
            },
          },
        },
      };

      const response = await admin.messaging().sendEachForMulticast(message);

      // Handle failed tokens
      if (response.failureCount > 0) {
        const failedTokens: string[] = [];
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            failedTokens.push(fcmTokens[idx]);
            this.logger.error(
              `Failed to send to token ${fcmTokens[idx]}: ${resp.error?.message}`,
            );
          }
        });

        // Remove invalid tokens
        await this.removeInvalidTokens(failedTokens);
      }

      this.logger.log(
        `Notification sent successfully to ${response.successCount} devices`,
      );

      return {
        message: 'Notification sent',
        successCount: response.successCount,
        failureCount: response.failureCount,
      };
    } catch (error) {
      this.logger.error('Failed to send notification:', error);
      throw new Error('Failed to send notification');
    }
  }

  async sendScheduleReminder(scheduleId: string, minutesBefore: number) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id: scheduleId },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                isActive: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!schedule) {
      this.logger.error(`Schedule ${scheduleId} not found`);
      return;
    }

    // Get all participants (including creator if not already in participants)
    const participantUserIds = schedule.participants.map((p) => p.user.id);
    const allUserIds = [
      ...new Set([...participantUserIds, schedule.createdById]),
    ];

    const title = `Reminder: ${schedule.title}`;
    const body = `Your schedule "${schedule.title}" starts in ${minutesBefore} minutes`;
    const data = {
      type: 'schedule_reminder',
      scheduleId: schedule.id,
      minutesBefore: minutesBefore.toString(),
    };

    await this.sendNotification({
      userIds: allUserIds,
      title,
      body,
      data,
    });

    // Mark notification as sent
    await this.prisma.scheduleNotification.updateMany({
      where: {
        scheduleId,
        minutesBefore,
      },
      data: {
        notified: true,
      },
    });

    this.logger.log(`Schedule reminder sent for ${schedule.title}`);
  }

  async getPendingNotifications() {
    const now = new Date();

    // Find schedules that have upcoming notifications that haven't been sent
    const pendingNotifications =
      await this.prisma.scheduleNotification.findMany({
        where: {
          notified: false,
        },
        include: {
          schedule: {
            include: {
              participants: {
                include: {
                  user: {
                    select: {
                      id: true,
                      fullName: true,
                      isActive: true,
                    },
                  },
                },
              },
              createdBy: {
                select: {
                  id: true,
                  fullName: true,
                },
              },
            },
          },
        },
      });

    // Filter notifications that should be sent now
    const notificationsToSend = pendingNotifications.filter((notification) => {
      const scheduleStartTime = new Date(notification.schedule.startTime);
      const notificationTime = new Date(
        scheduleStartTime.getTime() - notification.minutesBefore * 60 * 1000,
      );
      return notificationTime <= now;
    });

    return notificationsToSend;
  }

  private async removeInvalidTokens(tokens: string[]) {
    if (tokens.length === 0) return;

    try {
      await this.prisma.userDevice.deleteMany({
        where: {
          fcmToken: { in: tokens },
        },
      });
      this.logger.log(`Removed ${tokens.length} invalid FCM tokens`);
    } catch (error) {
      this.logger.error('Failed to remove invalid tokens:', error);
    }
  }
}
