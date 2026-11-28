import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { APP_CONFIG, AppConfig } from './infrastructure/config';
import { configureHttpApp } from './infrastructure/http';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<AppConfig>(APP_CONFIG);
  configureHttpApp(app, config);

  await app.listen(config.port);
  Logger.log(`Checkout API running on http://localhost:${config.port}/api`, 'Bootstrap');
  Logger.log(`Swagger docs available at http://localhost:${config.port}/api/docs`, 'Bootstrap');
}

void bootstrap();
