import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

import { NotificationStatus } from "../notification-status";

export class NotificationResponseDto {
  @ApiProperty({ example: "6f9098ee-fc91-45f8-875e-446f2f12f50b" })
  id!: string;

  @ApiProperty({ example: "user@example.com" })
  recipientEmail!: string;

  @ApiProperty({ example: "Your weekly report" })
  subject!: string;

  @ApiProperty({ example: "2030-09-01T10:00:00.000Z" })
  scheduledAt!: Date;

  @ApiProperty({
    enum: NotificationStatus,
    example: NotificationStatus.pending,
  })
  status!: NotificationStatus;

  @ApiProperty({ example: 0 })
  attempts!: number;

  @ApiPropertyOptional({ example: "Provider rejected the message" })
  lastError!: string | null;

  @ApiProperty({ example: "2026-08-24T10:00:00.000Z" })
  createdAt!: Date;

  @ApiPropertyOptional({ example: "2026-08-24T10:00:01.000Z" })
  deliveredAt!: Date | null;
}
