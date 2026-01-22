import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { GetAuditLogsDto, GetUserActivityDto } from './dto';
import { JwtAuthGuard, RolesGuard } from '../auth/guards';
import { CurrentUser, Roles } from '../auth/decorators';
import { UserRole } from '@prisma/client';

@Controller('audit-log')
@UseGuards(JwtAuthGuard)
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  findAll(@Query() query: GetAuditLogsDto, @CurrentUser() user: any) {
    return this.auditLogService.findAll(
      user,
      query.page,
      query.limit,
      query.entity,
      query.action,
      query.performedBy,
    );
  }

  @Get('stats')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getStats(@CurrentUser() user: any) {
    return this.auditLogService.getAuditStats(user);
  }

  @Get('entities')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getEntities(@CurrentUser() user: any) {
    return this.auditLogService.getAuditedEntities(user);
  }

  @Get('performers')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  getPerformers(@CurrentUser() user: any) {
    return this.auditLogService.getAuditPerformers(user);
  }

  @Get('entity/:entityId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  findByEntity(@Param('entityId') entityId: string, @CurrentUser() user: any) {
    return this.auditLogService.findByEntity(entityId, user);
  }

  @Get('user/:userId')
  getUserActivity(
    @Param('userId') userId: string,
    @Query() query: GetUserActivityDto,
    @CurrentUser() user: any,
  ) {
    return this.auditLogService.getUserActivity(
      userId,
      user,
      query.page,
      query.limit,
    );
  }
}
