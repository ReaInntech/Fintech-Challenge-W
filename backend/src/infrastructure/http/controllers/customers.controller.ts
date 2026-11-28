import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetCustomerByIdUseCase, GetCustomersUseCase } from '../../../application/use-cases';
import { unwrapResultOrThrow } from '../mappers/http-result.mapper';
import {
  CustomerResponseDto,
  DeliveryResponseDto,
  serializeCustomer,
  serializeDelivery,
  serializeTransaction,
  TransactionResponseDto,
} from '../mappers/response.mappers';

@ApiTags('Customers')
@Controller('customers')
export class CustomersController {
  public constructor(
    private readonly getCustomersUseCase: GetCustomersUseCase,
    private readonly getCustomerByIdUseCase: GetCustomerByIdUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List customers, optionally filtered by exact email' })
  @ApiQuery({ name: 'email', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Customer list' })
  public async findAll(@Query('email') email?: string): Promise<{ items: CustomerResponseDto[] }> {
    const customers = unwrapResultOrThrow(await this.getCustomersUseCase.execute(email));
    return {
      items: customers.map(serializeCustomer),
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get customer details with associated transactions and deliveries' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Customer profile with history' })
  @ApiResponse({ status: 404, description: 'Customer not found' })
  public async findById(@Param('id', ParseUUIDPipe) id: string): Promise<{
    customer: CustomerResponseDto;
    transactions: TransactionResponseDto[];
    deliveries: DeliveryResponseDto[];
  }> {
    const details = unwrapResultOrThrow(await this.getCustomerByIdUseCase.execute(id));
    return {
      customer: serializeCustomer(details.customer),
      transactions: details.transactions.map(serializeTransaction),
      deliveries: details.deliveries.map(serializeDelivery),
    };
  }
}
