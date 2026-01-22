import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { User, UserRole } from '@prisma/client';
import {
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { LoginDto, ChangePasswordDto, AdminPinDto } from './dto';
import { randomBytes } from 'crypto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (
      user &&
      user.isActive &&
      (await bcrypt.compare(password, user.passwordHash))
    ) {
      const { passwordHash, ...result } = user;
      return result;
    }
    return null;
  }

  async login(loginDto: LoginDto) {
    const { email, password } = loginDto;
    const user = await this.validateUser(email, password);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const { currentPassword, newPassword } = changePasswordDto;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );
    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashedNewPassword },
    });

    return { message: 'Password changed successfully' };
  }

  async resetUserPassword(
    adminId: string,
    targetUserId: string,
    adminPinDto: AdminPinDto,
  ) {
    // Verify admin role
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
      include: { adminPin: true },
    });

    if (!admin || admin.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can reset passwords');
    }

    const { pin } = adminPinDto;

    // Check if PIN exists and is not locked
    if (!admin.adminPin) {
      throw new BadRequestException('Admin PIN not set');
    }

    if (admin.adminPin.lockedUntil && admin.adminPin.lockedUntil > new Date()) {
      throw new ForbiddenException('Admin PIN is locked. Use OTP instead.');
    }

    // Verify PIN
    const isPinValid = await bcrypt.compare(pin, admin.adminPin.pinHash);

    if (!isPinValid) {
      // Increment failed attempts
      const failedAttempts = admin.adminPin.failedAttempts + 1;
      const shouldLock = failedAttempts >= 3;

      await this.prisma.adminPin.update({
        where: { adminId },
        data: {
          failedAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + 30 * 60 * 1000)
            : null, // Lock for 30 minutes
        },
      });

      throw new UnauthorizedException('Invalid PIN');
    }

    // Reset failed attempts on successful PIN verification
    await this.prisma.adminPin.update({
      where: { adminId },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    // Generate new password for target user
    const newPassword = this.generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash: hashedPassword },
    });

    return {
      message: 'Password reset successfully',
      temporaryPassword: newPassword,
    };
  }

  async setAdminPin(adminId: string, pin: string) {
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
    });

    if (!admin || admin.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can set PIN');
    }

    const hashedPin = await bcrypt.hash(pin, 10);

    await this.prisma.adminPin.upsert({
      where: { adminId },
      update: {
        pinHash: hashedPin,
        failedAttempts: 0,
        lockedUntil: null,
      },
      create: {
        adminId,
        pinHash: hashedPin,
      },
    });

    return { message: 'Admin PIN set successfully' };
  }

  async generateOtp(email: string): Promise<string> {
    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiredAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await this.prisma.otp.create({
      data: {
        email,
        otpCode,
        expiredAt,
      },
    });

    return otpCode;
  }

  async verifyOtp(email: string, otpCode: string): Promise<boolean> {
    const otp = await this.prisma.otp.findFirst({
      where: {
        email,
        otpCode,
        used: false,
        expiredAt: {
          gt: new Date(),
        },
      },
    });

    if (!otp) {
      return false;
    }

    // Mark OTP as used
    await this.prisma.otp.update({
      where: { id: otp.id },
      data: { used: true },
    });

    return true;
  }

  private generateTemporaryPassword(): string {
    return randomBytes(8).toString('hex');
  }
}
