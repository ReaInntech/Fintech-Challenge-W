#!/usr/bin/env node
import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as dotenv from 'dotenv';
import { BackendStack } from '../lib/backend-stack';
import { loadInfraConfig } from '../lib/config';
import { DatabaseStack } from '../lib/database-stack';
import { FrontendStack } from '../lib/frontend-stack';

// Load optional local infra/.env if present (never committed to Git).
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const config = loadInfraConfig();
const app = new cdk.App();

const env: cdk.Environment = {
  region: config.region,
  ...(config.account ? { account: config.account } : {}),
};

const databaseStack = new DatabaseStack(app, `CheckoutDatabaseStack-${config.environmentName}`, {
  env,
  environmentName: config.environmentName,
});

const backendStack = new BackendStack(app, `CheckoutBackendStack-${config.environmentName}`, {
  env,
  config,
  dbEndpointAddress: databaseStack.dbInstance.dbInstanceEndpointAddress,
  dbEndpointPort: databaseStack.dbInstance.dbInstanceEndpointPort,
  databaseName: databaseStack.databaseName,
  dbSecret: databaseStack.dbSecret,
});

new FrontendStack(app, `CheckoutFrontendStack-${config.environmentName}`, {
  env,
  environmentName: config.environmentName,
  apiOrigin: backendStack.apiOrigin,
  paymentGatewayOrigin: config.paymentGatewayOrigin,
});
