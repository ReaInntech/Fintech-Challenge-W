import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../../persistence/prisma';

@ApiTags('Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  public constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Check API and PostgreSQL database connectivity' })
  @ApiResponse({ status: 200, description: 'Service and database are healthy' })
  @ApiResponse({ status: 503, description: 'Database connectivity check failed' })
  public async getHealth(): Promise<{ status: string; database: string; timestamp: string }> {
    const dbHealthy = await this.prisma.checkHealth();
    const timestamp = new Date().toISOString();

    if (!dbHealthy) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        database: 'down',
        timestamp,
      });
    }

    return {
      status: 'ok',
      database: 'up',
      timestamp,
    };
  }
}
