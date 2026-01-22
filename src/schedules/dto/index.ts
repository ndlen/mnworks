import {
  IsString,
  IsOptional,
  IsDateString,
  IsNumber,
  IsBoolean,
  IsArray,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateScheduleDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsDateString()
  startTime: string;

  @IsNumber()
  @Min(1)
  durationMinutes: number;

  @IsBoolean()
  @IsOptional()
  isPersonal?: boolean;

  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  participantIds?: string[];

  @IsArray()
  @IsNumber({}, { each: true })
  @Min(1, { each: true })
  @IsOptional()
  reminderMinutes?: number[];
}

export class UpdateScheduleDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsDateString()
  @IsOptional()
  startTime?: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  durationMinutes?: number;

  @IsBoolean()
  @IsOptional()
  isPersonal?: boolean;

  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  participantIds?: string[];

  @IsArray()
  @IsNumber({}, { each: true })
  @Min(1, { each: true })
  @IsOptional()
  reminderMinutes?: number[];
}
