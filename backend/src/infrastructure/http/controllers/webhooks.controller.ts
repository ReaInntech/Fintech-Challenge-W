import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HandlePaymentWebhookUseCase } from '../../../application/use-cases';
import { PaymentWebhookDto } from '../dto/payment-webhook.dto';
import { unwrapResultOrThrow } from '../mappers/http-result.mapper';

@ApiTags('Webhooks')
@SkipThrottle()
@Controller('webhooks')
export class WebhooksController {
  public constructor(private readonly handlePaymentWebhookUseCase: HandlePaymentWebhookUseCase) {}

  @Post('payment')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: false,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  @ApiOperation({
    summary:
      'Receive SHA-256 checksum-verified asynchronous payment events from the Payment Gateway',
  })
  @ApiHeader({
    name: 'x-event-checksum',
    required: false,
    description: 'Optional SHA-256 checksum header matching signature.checksum',
  })
  @ApiResponse({ status: 200, description: 'Webhook accepted and processed idempotently' })
  @ApiResponse({ status: 400, description: 'Malformed webhook payload' })
  @ApiResponse({ status: 401, description: 'Invalid SHA-256 event signature' })
  public async handlePaymentEvent(
    @Body() dto: PaymentWebhookDto,
    @Headers('x-event-checksum') headerChecksum?: string,
  ): Promise<{ received: true; processed: boolean }> {
    return unwrapResultOrThrow(
      await this.handlePaymentWebhookUseCase.execute({
        event: dto.event,
        data: dto.data,
        signature: dto.signature,
        timestamp: dto.timestamp,
        headerChecksum,
      }),
    );
  }
}
