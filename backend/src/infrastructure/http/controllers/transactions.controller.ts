import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CheckoutConfigOutput,
  CreateTransactionUseCase,
  GetCheckoutConfigUseCase,
  GetTransactionUseCase,
  ProcessPaymentUseCase,
} from '../../../application/use-cases';
import { CreateTransactionDto } from '../dto/create-transaction.dto';
import { ProcessPaymentDto } from '../dto/process-payment.dto';
import { unwrapResultOrThrow } from '../mappers/http-result.mapper';
import {
  DeliveryResponseDto,
  serializeDelivery,
  serializeTransaction,
  TransactionResponseDto,
} from '../mappers/response.mappers';

@ApiTags('Transactions')
@Controller('transactions')
export class TransactionsController {
  public constructor(
    private readonly getCheckoutConfigUseCase: GetCheckoutConfigUseCase,
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    private readonly processPaymentUseCase: ProcessPaymentUseCase,
    private readonly getTransactionUseCase: GetTransactionUseCase,
  ) {}

  @Get('config')
  @ApiOperation({
    summary: 'Fetch authoritative checkout fees and Payment Gateway acceptance tokens/terms',
  })
  @ApiResponse({ status: 200, description: 'Checkout configuration and acceptance tokens' })
  @ApiResponse({ status: 502, description: 'External Payment Gateway unreachable' })
  public async getConfig(): Promise<CheckoutConfigOutput> {
    return unwrapResultOrThrow(await this.getCheckoutConfigUseCase.execute());
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Create a PENDING checkout transaction with server-computed COP totals',
  })
  @ApiResponse({ status: 201, description: 'PENDING transaction created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Product not found' })
  @ApiResponse({ status: 409, description: 'Insufficient product stock' })
  public async create(@Body() dto: CreateTransactionDto): Promise<TransactionResponseDto> {
    const transaction = unwrapResultOrThrow(
      await this.createTransactionUseCase.execute({
        productId: dto.productId,
        quantity: dto.quantity,
        customer: dto.customer,
        shippingAddress: dto.shippingAddress,
      }),
    );

    return serializeTransaction(transaction);
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Execute card payment against Sandbox Payment Gateway, poll status, and settle stock/delivery atomically',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Payment processed (final or pending status)' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  @ApiResponse({ status: 409, description: 'Invalid state transition or insufficient stock' })
  @ApiResponse({ status: 502, description: 'Payment Gateway error' })
  public async pay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessPaymentDto,
  ): Promise<{ transaction: TransactionResponseDto; delivery: DeliveryResponseDto | null }> {
    const output = unwrapResultOrThrow(
      await this.processPaymentUseCase.execute({
        transactionId: id,
        cardToken: dto.cardToken,
        acceptanceToken: dto.acceptanceToken,
        acceptPersonalAuthToken: dto.acceptPersonalAuthToken,
        installments: dto.installments,
        cardBrand: dto.cardBrand,
        cardLastFour: dto.cardLastFour,
      }),
    );

    return {
      transaction: serializeTransaction(output.transaction),
      delivery: output.delivery ? serializeDelivery(output.delivery) : null,
    };
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Retrieve transaction status (syncs from Payment Gateway if PENDING with a gateway reference)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Transaction status and delivery if approved' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  public async findById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ transaction: TransactionResponseDto; delivery: DeliveryResponseDto | null }> {
    const output = unwrapResultOrThrow(await this.getTransactionUseCase.execute(id));
    return {
      transaction: serializeTransaction(output.transaction),
      delivery: output.delivery ? serializeDelivery(output.delivery) : null,
    };
  }
}
