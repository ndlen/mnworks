import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, AuditAction } from '@prisma/client';

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    currentUser: { id: string; role: UserRole },
    page: number = 1,
    limit: number = 50,
    entity?: string,
    action?: AuditAction,
    performedBy?: string,
  ) {
    // Only admins can view audit logs
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view audit logs');
    }

    // Validate pagination parameters
    const validatedPage = Math.max(1, page);
    const validatedLimit = Math.min(100, Math.max(1, limit));
    const skip = (validatedPage - 1) * validatedLimit;

    // Build where clause
    const whereClause: any = {};

    if (entity) {
      whereClause.entity = entity;
    }

    if (action) {
      whereClause.action = action;
    }

    if (performedBy) {
      whereClause.performedBy = performedBy;
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: whereClause,
        include: {
          performer: {
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: validatedLimit,
      }),
      this.prisma.auditLog.count({
        where: whereClause,
      }),
    ]);

    return {
      logs,
      pagination: {
        page: validatedPage,
        limit: validatedLimit,
        total,
        totalPages: Math.ceil(total / validatedLimit),
      },
    };
  }

  async findByEntity(
    entityId: string,
    currentUser: { id: string; role: UserRole },
  ) {
    // Only admins can view audit logs
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view audit logs');
    }

    return this.prisma.auditLog.findMany({
      where: {
        entityId,
      },
      include: {
        performer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getAuditStats(currentUser: { id: string; role: UserRole }) {
    // Only admins can view audit stats
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view audit stats');
    }

    const [totalLogs, actionStats, entityStats, recentActivity] =
      await Promise.all([
        // Total logs count
        this.prisma.auditLog.count(),

        // Actions breakdown
        this.prisma.auditLog.groupBy({
          by: ['action'],
          _count: {
            action: true,
          },
        }),

        // Entity types breakdown
        this.prisma.auditLog.groupBy({
          by: ['entity'],
          _count: {
            entity: true,
          },
        }),

        // Recent activity (last 24 hours)
        this.prisma.auditLog.count({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          },
        }),
      ]);

    return {
      totalLogs,
      recentActivity,
      actionBreakdown: actionStats.reduce(
        (acc, item) => {
          acc[item.action] = item._count.action;
          return acc;
        },
        {} as Record<string, number>,
      ),
      entityBreakdown: entityStats.reduce(
        (acc, item) => {
          acc[item.entity] = item._count.entity;
          return acc;
        },
        {} as Record<string, number>,
      ),
    };
  }

  async getUserActivity(
    userId: string,
    currentUser: { id: string; role: UserRole },
    page: number = 1,
    limit: number = 20,
  ) {
    // Users can only see their own activity, admins can see anyone's
    if (currentUser.role !== UserRole.ADMIN && currentUser.id !== userId) {
      throw new ForbiddenException('You can only view your own activity');
    }

    const validatedPage = Math.max(1, page);
    const validatedLimit = Math.min(50, Math.max(1, limit));
    const skip = (validatedPage - 1) * validatedLimit;

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: {
          performedBy: userId,
        },
        include: {
          performer: {
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: validatedLimit,
      }),
      this.prisma.auditLog.count({
        where: {
          performedBy: userId,
        },
      }),
    ]);

    return {
      logs,
      pagination: {
        page: validatedPage,
        limit: validatedLimit,
        total,
        totalPages: Math.ceil(total / validatedLimit),
      },
    };
  }

  // Utility method to create audit log entries (used by other services)
  async createLog(
    action: AuditAction,
    entity: string,
    entityId: string,
    oldValue: any,
    newValue: any,
    performedBy: string,
  ) {
    return this.prisma.auditLog.create({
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

  // Get entities that have been audited (for filtering)
  async getAuditedEntities(currentUser: { id: string; role: UserRole }) {
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view audit information');
    }

    const entities = await this.prisma.auditLog.findMany({
      distinct: ['entity'],
      select: {
        entity: true,
      },
      orderBy: {
        entity: 'asc',
      },
    });

    return entities.map((e) => e.entity);
  }

  // Get users who have performed audited actions (for filtering)
  async getAuditPerformers(currentUser: { id: string; role: UserRole }) {
    if (currentUser.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view audit information');
    }

    const performers = await this.prisma.auditLog.findMany({
      distinct: ['performedBy'],
      select: {
        performedBy: true,
        performer: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: {
        performer: {
          fullName: 'asc',
        },
      },
    });

    return performers.map((p) => p.performer);
  }
}
