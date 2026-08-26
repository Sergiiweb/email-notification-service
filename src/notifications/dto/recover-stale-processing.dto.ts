import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class RecoverStaleProcessingDto {
  @ApiPropertyOptional({
    type: Number,
    default: 300,
    minimum: 1,
    maximum: 86_400,
    description:
      "Processing notifications older than this number of seconds are marked as failed.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86_400)
  staleAfterSeconds = 300;
}
