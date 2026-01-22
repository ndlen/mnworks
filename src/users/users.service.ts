import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto, UpdateUserStatusDto } from './dto';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto, currentUserId: string) {
    const { fullName, email, password, role } = createUserDto;

    // Check if email is already taken
    if (email) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        throw new ConflictException('Email already exists');
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await this.prisma.user.create({
      data: {
        fullName,
        email,
        passwordHash: hashedPassword,
        role,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Log user creation
    await this.createAuditLog(
      'CREATE',
      'User',
      user.id,
      null,
      user,
      currentUserId,
    );

    return user;
  }

  async findAll(currentUserRole: UserRole) {
    // Only admins can see all users
    if (currentUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can view all users');
    }

    return this.prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string, currentUser: { id: string; role: UserRole }) {
    // Users can only see their own profile, admins can see anyone
    if (currentUser.role !== UserRole.ADMIN && currentUser.id !== id) {
      throw new ForbiddenException('You can only access your own profile');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    currentUser: { id: string; role: UserRole },
  ) {
    // Users can only update their own profile, admins can update anyone
    if (currentUser.role !== UserRole.ADMIN && currentUser.id !== id) {
      throw new ForbiddenException('You can only update your own profile');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!existingUser) {
      throw new NotFoundException('User not found');
    }

    // Check email uniqueness if email is being updated
    if (updateUserDto.email && updateUserDto.email !== existingUser.email) {
      const emailExists = await this.prisma.user.findUnique({
        where: { email: updateUserDto.email },
      });

      if (emailExists) {
        throw new ConflictException('Email already exists');
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: updateUserDto,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Log user update
    await this.createAuditLog(
      'UPDATE',
      'User',
      id,
      existingUser,
      updatedUser,
      currentUser.id,
    );

    return updatedUser;
  }

  async updateStatus(
    id: string,
    updateStatusDto: UpdateUserStatusDto,
    currentUserId: string,
  ) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!existingUser) {
      throw new NotFoundException('User not found');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: { isActive: updateStatusDto.isActive },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Log status change
    await this.createAuditLog(
      'UPDATE',
      'User',
      id,
      { isActive: existingUser.isActive },
      { isActive: updatedUser.isActive },
      currentUserId,
    );

    return updatedUser;
  }

  async getWeeklyTimetable(
    userId?: string,
    currentUser?: { id: string; role: UserRole },
  ) {
    if (!currentUser) {
      throw new ForbiddenException('Authentication required');
    }

    // If userId is provided, ensure user has permission to view it
    if (userId) {
      if (currentUser.role !== UserRole.ADMIN && currentUser.id !== userId) {
        throw new ForbiddenException('You can only view your own timetable');
      }
    } else {
      // If no userId provided, show all (admin only)
      if (currentUser.role !== UserRole.ADMIN) {
        throw new ForbiddenException('Only admins can view all timetables');
      }
    }

    const whereClause = userId
      ? {
          participants: {
            some: {
              userId: userId,
            },
          },
        }
      : {}; // No filter for admin viewing all

    const schedules = await this.prisma.schedule.findMany({
      where: {
        ...whereClause,
        startTime: {
          gte: new Date(
            new Date().setDate(new Date().getDate() - new Date().getDay()),
          ), // Start of current week
          lt: new Date(
            new Date().setDate(new Date().getDate() - new Date().getDay() + 7),
          ), // Start of next week
        },
      },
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
    });

    return schedules;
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
