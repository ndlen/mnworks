import {
  Controller,
  Post,
  Body,
  UseGuards,
  Patch,
  Param,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  LoginDto,
  ChangePasswordDto,
  AdminPinDto,
  SetAdminPinDto,
} from './dto';
import { JwtAuthGuard, RolesGuard } from './guards';
import { CurrentUser, Roles } from './decorators';
import { UserRole } from '@prisma/client';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('change-password')
  changePassword(
    @CurrentUser() user: any,
    @Body() changePasswordDto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, changePasswordDto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post('set-admin-pin')
  setAdminPin(
    @CurrentUser() user: any,
    @Body() setAdminPinDto: SetAdminPinDto,
  ) {
    return this.authService.setAdminPin(user.id, setAdminPinDto.pin);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post('reset-password/:userId')
  resetUserPassword(
    @CurrentUser() admin: any,
    @Param('userId') userId: string,
    @Body() adminPinDto: AdminPinDto,
  ) {
    return this.authService.resetUserPassword(admin.id, userId, adminPinDto);
  }

  @Post('generate-otp')
  async generateOtp(@Body('email') email: string) {
    const otpCode = await this.authService.generateOtp(email);
    // In a real application, you would send this via email
    // For demo purposes, we're returning it in the response
    return {
      message: 'OTP generated successfully',
      otp: otpCode, // Remove this in production!
    };
  }

  @Post('verify-otp')
  async verifyOtp(
    @Body('email') email: string,
    @Body('otpCode') otpCode: string,
  ) {
    const isValid = await this.authService.verifyOtp(email, otpCode);
    if (!isValid) {
      return { message: 'Invalid or expired OTP' };
    }
    return { message: 'OTP verified successfully' };
  }
}
