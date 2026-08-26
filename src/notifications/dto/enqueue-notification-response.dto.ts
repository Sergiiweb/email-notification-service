import { ApiProperty } from "@nestjs/swagger";

export class EnqueueNotificationResponseDto {
  @ApiProperty({ example: "58b10f08-0a69-43c5-9c14-b5c0c515b961" })
  jobId!: string;
}
