import {
  Controller,
  Get,
  Post,
  Body,
  Delete,
  Param,
  UseGuards,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { RegisterDeviceDto, SendNotificationDto } from './dto';
import { JwtAuthGuard, RolesGuard } from '../auth/guards';
import { CurrentUser, Roles } from '../auth/decorators';
import { UserRole } from '@prisma/client';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('register-device')
  registerDevice(
    @CurrentUser() user: any,
    @Body() registerDeviceDto: RegisterDeviceDto,
  ) {
    return this.notificationsService.registerDevice(user.id, registerDeviceDto);
  }

  @Delete('unregister-device/:fcmToken')
  unregisterDevice(
    @CurrentUser() user: any,
    @Param('fcmToken') fcmToken: string,
  ) {
    return this.notificationsService.unregisterDevice(user.id, fcmToken);
  }

  @Get('devices')
  getUserDevices(@CurrentUser() user: any) {
    return this.notificationsService.getUserDevices(user.id);
  }

  @Post('send')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  sendNotification(@Body() sendNotificationDto: SendNotificationDto) {
    return this.notificationsService.sendNotification(sendNotificationDto);
  }

  @Get('pending')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getPendingNotifications() {
    return this.notificationsService.getPendingNotifications();
  }
}
