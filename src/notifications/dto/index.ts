import {
  IsString,
  IsArray,
  IsOptional,
  IsObject,
  IsUUID,
} from 'class-validator';

export class RegisterDeviceDto {
  @IsString()
  fcmToken: string;
}

export class SendNotificationDto {
  @IsArray()
  @IsUUID('4', { each: true })
  userIds: string[];

  @IsString()
  title: string;

  @IsString()
  body: string;

  @IsObject()
  @IsOptional()
  data?: Record<string, string>;
}
