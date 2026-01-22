import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateScheduleDto, UpdateScheduleDto } from './dto';
import { UserRole } from '@prisma/client';

@Injectable()
export class SchedulesService {
  constructor(private prisma: PrismaService) {}

  async create(
    createScheduleDto: CreateScheduleDto,
    currentUser: { id: string; role: UserRole },
  ) {
    const {
      title,
      content,
      startTime,
      durationMinutes,
      isPersonal,
      participantIds,
      reminderMinutes = [],
    } = createScheduleDto;

    // Validate participants exist
    if (participantIds && participantIds.length > 0) {
      const existingUsers = await this.prisma.user.findMany({
        where: { id: { in: participantIds }, isActive: true },
        select: { id: true },
      });

      if (existingUsers.length !== participantIds.length) {
        throw new NotFoundException(
          'One or more participants not found or inactive',
        );
      }
    }

    // Create schedule
    const schedule = await this.prisma.schedule.create({
      data: {
        title,
        content,
        startTime: new Date(startTime),
        durationMinutes,
        isPersonal: isPersonal || false,
        createdById: currentUser.id,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Add participants
    if (participantIds && participantIds.length > 0) {
      await this.prisma.scheduleParticipant.createMany({
        data: participantIds.map((userId) => ({
          scheduleId: schedule.id,
          userId,
        })),
      });
    }

    // Create notifications
    if (reminderMinutes.length > 0) {
      await this.prisma.scheduleNotification.createMany({
        data: reminderMinutes.map((minutes) => ({
          scheduleId: schedule.id,
          minutesBefore: minutes,
        })),
      });
    }

    // Log schedule creation
    await this.createAuditLog(
      'CREATE',
      'Schedule',
      schedule.id,
      null,
      {
        title: schedule.title,
        startTime: schedule.startTime,
        isPersonal: schedule.isPersonal,
        participantCount: participantIds?.length || 0,
      },
      currentUser.id,
    );

    return this.findOne(schedule.id, currentUser);
  }

  async findAll(currentUser: { id: string; role: UserRole }) {
    // Build where clause based on user role and permissions
    const whereClause: any = {};

    if (currentUser.role === UserRole.ADMIN) {
      // Admin can see all schedules
    } else {
      // Regular users can only see:
      // 1. Their own personal schedules
      // 2. Public schedules where they are participants
      whereClause.OR = [
        {
          AND: [{ isPersonal: true }, { createdById: currentUser.id }],
        },
        {
          AND: [
            { isPersonal: false },
            {
              participants: {
                some: { userId: currentUser.id },
              },
            },
          ],
        },
      ];
    }

    return this.prisma.schedule.findMany({
      where: whereClause,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
        notifications: true,
      },
      orderBy: {
        startTime: 'asc',
      },
    });
  }

  async findOne(id: string, currentUser: { id: string; role: UserRole }) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
        notifications: true,
      },
    });

    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }

    // Check permission to view
    if (currentUser.role !== UserRole.ADMIN) {
      const isCreator = schedule.createdById === currentUser.id;
      const isParticipant = schedule.participants.some(
        (p) => p.userId === currentUser.id,
      );

      if (!isCreator && !isParticipant) {
        throw new ForbiddenException(
          'You do not have permission to view this schedule',
        );
      }
    }

    return schedule;
  }

  async update(
    id: string,
    updateScheduleDto: UpdateScheduleDto,
    currentUser: { id: string; role: UserRole },
  ) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        participants: true,
        notifications: true,
      },
    });

    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }

    // Check permission to update
    if (
      currentUser.role !== UserRole.ADMIN &&
      schedule.createdById !== currentUser.id
    ) {
      throw new ForbiddenException('You can only update your own schedules');
    }

    const { participantIds, reminderMinutes, ...scheduleData } =
      updateScheduleDto;

    // Store old values for audit
    const oldValues = {
      title: schedule.title,
      content: schedule.content,
      startTime: schedule.startTime,
      durationMinutes: schedule.durationMinutes,
      isPersonal: schedule.isPersonal,
    };

    // Update schedule
    const updatedSchedule = await this.prisma.schedule.update({
      where: { id },
      data: {
        ...scheduleData,
        startTime: scheduleData.startTime
          ? new Date(scheduleData.startTime)
          : undefined,
      },
    });

    // Update participants if provided
    if (participantIds !== undefined) {
      // Remove existing participants
      await this.prisma.scheduleParticipant.deleteMany({
        where: { scheduleId: id },
      });

      // Add new participants
      if (participantIds.length > 0) {
        const existingUsers = await this.prisma.user.findMany({
          where: { id: { in: participantIds }, isActive: true },
          select: { id: true },
        });

        if (existingUsers.length !== participantIds.length) {
          throw new NotFoundException(
            'One or more participants not found or inactive',
          );
        }

        await this.prisma.scheduleParticipant.createMany({
          data: participantIds.map((userId) => ({
            scheduleId: id,
            userId,
          })),
        });
      }
    }

    // Update notifications if provided
    if (reminderMinutes !== undefined) {
      // Remove existing notifications
      await this.prisma.scheduleNotification.deleteMany({
        where: { scheduleId: id },
      });

      // Add new notifications
      if (reminderMinutes.length > 0) {
        await this.prisma.scheduleNotification.createMany({
          data: reminderMinutes.map((minutes) => ({
            scheduleId: id,
            minutesBefore: minutes,
          })),
        });
      }
    }

    // Log schedule update
    await this.createAuditLog(
      'UPDATE',
      'Schedule',
      id,
      oldValues,
      {
        title: updatedSchedule.title,
        content: updatedSchedule.content,
        startTime: updatedSchedule.startTime,
        durationMinutes: updatedSchedule.durationMinutes,
        isPersonal: updatedSchedule.isPersonal,
      },
      currentUser.id,
    );

    return this.findOne(id, currentUser);
  }

  async remove(id: string, currentUser: { id: string; role: UserRole }) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
    });

    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }

    // Check permission to delete
    if (
      currentUser.role !== UserRole.ADMIN &&
      schedule.createdById !== currentUser.id
    ) {
      throw new ForbiddenException('You can only delete your own schedules');
    }

    // Store values for audit before deletion
    const scheduleData = {
      title: schedule.title,
      content: schedule.content,
      startTime: schedule.startTime,
      durationMinutes: schedule.durationMinutes,
      isPersonal: schedule.isPersonal,
    };

    await this.prisma.schedule.delete({
      where: { id },
    });

    // Log schedule deletion
    await this.createAuditLog(
      'DELETE',
      'Schedule',
      id,
      scheduleData,
      null,
      currentUser.id,
    );

    return { message: 'Schedule deleted successfully' };
  }

  async getUpcomingSchedules(currentUser: { id: string; role: UserRole }) {
    const now = new Date();
    const whereClause: any = {
      startTime: {
        gte: now,
      },
    };

    // Apply user-specific filters
    if (currentUser.role !== UserRole.ADMIN) {
      whereClause.OR = [
        {
          AND: [{ isPersonal: true }, { createdById: currentUser.id }],
        },
        {
          AND: [
            { isPersonal: false },
            {
              participants: {
                some: { userId: currentUser.id },
              },
            },
          ],
        },
      ];
    }

    return this.prisma.schedule.findMany({
      where: whereClause,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
      orderBy: {
        startTime: 'asc',
      },
      take: 10, // Limit to next 10 schedules
    });
  }

  private async createAuditLog(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    entity: string,
    entityId: string,
    oldValue: any,
    newValue: any,
    performedBy: string,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entity,
        entityId,
        oldValue: oldValue,
        newValue: newValue,
        performedBy,
      },
    });
  }
}
