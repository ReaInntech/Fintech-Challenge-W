import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CustomerInputDto {
  @ApiProperty({ example: 'Laura Gomez', minLength: 2, maxLength: 150 })
  @IsString()
  @Length(2, 150)
  public fullName!: string;

  @ApiProperty({ example: 'laura.gomez@example.com' })
  @IsEmail()
  public email!: string;

  @ApiProperty({ example: '+573001234567', minLength: 7, maxLength: 30 })
  @IsString()
  @Length(7, 30)
  public phone!: string;
}

export class ShippingAddressDto {
  @ApiProperty({ example: 'Calle 100 # 15-20 Apto 402', minLength: 5, maxLength: 200 })
  @IsString()
  @Length(5, 200)
  public address!: string;

  @ApiProperty({ example: 'Bogota', minLength: 2, maxLength: 100 })
  @IsString()
  @Length(2, 100)
  public city!: string;

  @ApiProperty({ example: 'Cundinamarca', minLength: 2, maxLength: 100 })
  @IsString()
  @Length(2, 100)
  public region!: string;

  @ApiProperty({ example: '110111', minLength: 3, maxLength: 20 })
  @IsString()
  @Length(3, 20)
  public postalCode!: string;
}

export class CreateTransactionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  public productId!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  public quantity!: number;

  @ApiProperty({ type: CustomerInputDto })
  @ValidateNested()
  @Type(() => CustomerInputDto)
  public customer!: CustomerInputDto;

  @ApiProperty({ type: ShippingAddressDto })
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  public shippingAddress!: ShippingAddressDto;
}
