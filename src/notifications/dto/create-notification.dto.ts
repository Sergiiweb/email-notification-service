import { Transform } from "class-transformer";
import { IsDateString, IsEmail, IsString, Length } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateNotificationDto {
  @ApiProperty({ example: "user@example.com" })
  @IsEmail()
  @Transform(({ value }: { value: unknown }) => normalizeEmail(value))
  recipientEmail!: string;

  @ApiProperty({ example: "Your weekly report", minLength: 1, maxLength: 120 })
  @IsString()
  @Transform(({ value }: { value: unknown }) => trimString(value))
  @Length(1, 120)
  subject!: string;

  @ApiProperty({ example: "2030-09-01T10:00:00.000Z" })
  @IsDateString()
  scheduledAt!: string;
}

function normalizeEmail(value: unknown): unknown {
  return typeof value === "string" ? value.trim().toLowerCase() : value;
}

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}
