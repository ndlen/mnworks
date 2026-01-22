import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(6)
  currentPassword: string;

  @IsString()
  @MinLength(6)
  newPassword: string;
}

export class AdminPinDto {
  @IsString()
  @MinLength(4)
  pin: string;
}

export class SetAdminPinDto {
  @IsString()
  @MinLength(4)
  pin: string;
}

export class VerifyOtpDto {
  @IsEmail()
  email: string;

  @IsString()
  otpCode: string;
}
