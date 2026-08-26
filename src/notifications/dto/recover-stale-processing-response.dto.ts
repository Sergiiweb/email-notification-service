import { ApiProperty } from "@nestjs/swagger";

export class RecoverStaleProcessingResponseDto {
  @ApiProperty({ example: 2 })
  recovered!: number;

  @ApiProperty({ example: "2026-08-24T10:00:00.000Z" })
  staleBefore!: Date;
}
