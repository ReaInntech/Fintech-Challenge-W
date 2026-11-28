import 'reflect-metadata';
import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import { Callback, Context, Handler } from 'aws-lambda';
import { Express } from 'express';
import { AppModule } from './app.module';
import { APP_CONFIG, AppConfig } from './infrastructure/config';
import { configureHttpApp } from './infrastructure/http';

let cachedServer: Handler | undefined;

async function bootstrapServer(): Promise<Handler> {
  if (!cachedServer) {
    const app = await NestFactory.create(AppModule);
    const config = app.get<AppConfig>(APP_CONFIG);
    configureHttpApp(app, config);
    await app.init();

    const expressApp = app.getHttpAdapter().getInstance() as Express;
    cachedServer = serverlessExpress({ app: expressApp });
  }
  return cachedServer;
}

export const handler: Handler = async (
  event: unknown,
  context: Context,
  callback: Callback,
): Promise<unknown> => {
  const server = await bootstrapServer();
  return server(event, context, callback);
};

