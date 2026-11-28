import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { CardBrand } from '../../../domain/entities';

export class ProcessPaymentDto {
  @ApiProperty({
    description: 'Short-lived tokenized card identifier generated directly on the Frontend',
    example: 'tok_stagtest_12345_abcdef',
  })
  @IsString()
  @IsNotEmpty()
  public cardToken!: string;

  @ApiProperty({
    description: 'Presigned merchant acceptance token returned by GET /api/transactions/config',
  })
  @IsString()
  @IsNotEmpty()
  public acceptanceToken!: string;

  @ApiPropertyOptional({
    description: 'Optional presigned personal data authorization token',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  public acceptPersonalAuthToken?: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 36 })
  @IsInt()
  @Min(1)
  @Max(36)
  public installments!: number;

  @ApiProperty({ enum: ['VISA', 'MASTERCARD'], example: 'VISA' })
  @IsIn(['VISA', 'MASTERCARD'])
  public cardBrand!: CardBrand;

  @ApiProperty({ example: '4242', pattern: '^\\d{4}$' })
  @IsString()
  @Matches(/^\d{4}$/, { message: 'cardLastFour must be exactly 4 numeric digits' })
  public cardLastFour!: string;
}
