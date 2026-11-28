import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetDeliveriesUseCase, GetDeliveryByIdUseCase } from '../../../application/use-cases';
import { unwrapResultOrThrow } from '../mappers/http-result.mapper';
import { DeliveryResponseDto, serializeDelivery } from '../mappers/response.mappers';

@ApiTags('Deliveries')
@Controller('deliveries')
export class DeliveriesController {
  public constructor(
    private readonly getDeliveriesUseCase: GetDeliveriesUseCase,
    private readonly getDeliveryByIdUseCase: GetDeliveryByIdUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List deliveries filtered by customerId or transactionId' })
  @ApiQuery({ name: 'customerId', required: false, format: 'uuid' })
  @ApiQuery({ name: 'transactionId', required: false, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Delivery list' })
  public async findAll(
    @Query('customerId', new ParseUUIDPipe({ optional: true })) customerId?: string,
    @Query('transactionId', new ParseUUIDPipe({ optional: true })) transactionId?: string,
  ): Promise<{ items: DeliveryResponseDto[] }> {
    const deliveries = unwrapResultOrThrow(
      await this.getDeliveriesUseCase.execute({ customerId, transactionId }),
    );
    return {
      items: deliveries.map(serializeDelivery),
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single delivery record by UUID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Delivery details' })
  @ApiResponse({ status: 404, description: 'Delivery not found' })
  public async findById(@Param('id', ParseUUIDPipe) id: string): Promise<DeliveryResponseDto> {
    const delivery = unwrapResultOrThrow(await this.getDeliveryByIdUseCase.execute(id));
    return serializeDelivery(delivery);
  }
}
