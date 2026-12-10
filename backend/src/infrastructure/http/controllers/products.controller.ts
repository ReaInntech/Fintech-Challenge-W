import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetProductByIdUseCase, GetProductsUseCase } from '../../../application/use-cases';
import { unwrapResultOrThrow } from '../mappers/http-result.mapper';
import { ProductResponseDto, serializeProduct } from '../mappers/response.mappers';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  public constructor(
    private readonly getProductsUseCase: GetProductsUseCase,
    private readonly getProductByIdUseCase: GetProductByIdUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all seeded store products with live stock and checkout fees' })
  @ApiResponse({ status: 200, description: 'Product catalog with live stock' })
  public async findAll(): Promise<{
    items: ProductResponseDto[];
    fees: {
      baseFeeInCents: number;
      deliveryFeeInCents: number;
      vatRatePercent: number;
      currency: 'COP';
    };
  }> {
    const output = unwrapResultOrThrow(await this.getProductsUseCase.execute());
    return {
      items: output.items.map(serializeProduct),
      fees: output.fees,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single product by UUID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Product details' })
  @ApiResponse({ status: 400, description: 'Invalid UUID' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  public async findById(@Param('id', ParseUUIDPipe) id: string): Promise<ProductResponseDto> {
    const product = unwrapResultOrThrow(await this.getProductByIdUseCase.execute(id));
    return serializeProduct(product);
  }
}
