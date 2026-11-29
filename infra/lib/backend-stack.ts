import * as fs from 'node:fs';
import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { InfraDeployConfig } from './config';

export interface BackendStackProps extends cdk.StackProps {
  readonly config: InfraDeployConfig;
  readonly dbEndpointAddress: string;
  readonly dbEndpointPort: string;
  readonly databaseName: string;
  readonly dbSecret: secretsmanager.ISecret;
  readonly lambdaCode?: lambda.Code;
}

function resolveDefaultLambdaCode(): lambda.Code {
  const stagedPath = path.resolve(__dirname, '../.staging/backend-lambda');
  if (fs.existsSync(path.join(stagedPath, 'dist/lambda.js'))) {
    return lambda.Code.fromAsset(stagedPath);
  }

  // Fallback for CI `cdk synth` and CDK unit tests where production bundle staging is skipped.
  return lambda.Code.fromInline(
    'exports.handler = async () => ({ statusCode: 503, body: "Run scripts/prepare-lambda-bundle.sh before cdk deploy" });',
  );
}

export class BackendStack extends cdk.Stack {
  public readonly apiHandler: lambda.Function;
  public readonly httpApi: apigwv2.HttpApi;
  public readonly apiOrigin: string;
  public readonly apiBaseUrl: string;

  public constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    const { config, dbEndpointAddress, dbEndpointPort, databaseName, dbSecret } = props;

    // CloudFormation dynamic references resolve DB credentials securely at deploy time
    // without embedding plaintext passwords in synthesized templates.
    const dbUsernameRef = `{{resolve:secretsmanager:${dbSecret.secretArn}:SecretString:username}}`;
    const dbPasswordRef = `{{resolve:secretsmanager:${dbSecret.secretArn}:SecretString:password}}`;
    const databaseUrl = `postgresql://${dbUsernameRef}:${dbPasswordRef}@${dbEndpointAddress}:${dbEndpointPort}/${databaseName}?schema=public&sslmode=require`;

    const apiLogGroup = new logs.LogGroup(this, 'CheckoutApiLogGroup', {
      retention: logs.RetentionDays.TWO_WEEKS,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Deployed OUTSIDE VPC for $0 NAT Gateway cost and direct HTTPS outbound to the Payment Gateway.
    // Architecture.X86_64 matches Prisma's `rhel-openssl-3.0.x` binaryTarget (ADR-027).
    this.apiHandler = new lambda.Function(this, 'CheckoutApiHandler', {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.X86_64,
      handler: 'dist/lambda.handler',
      code: props.lambdaCode ?? resolveDefaultLambdaCode(),
      memorySize: 512,
      timeout: cdk.Duration.seconds(29),
      logGroup: apiLogGroup,
      environment: {
        NODE_ENV: 'production',
        DATABASE_URL: databaseUrl,
        CORS_ALLOWED_ORIGINS: config.corsAllowedOrigins,
        PAYMENT_GATEWAY_BASE_URL: config.paymentGatewayBaseUrl,
        PAYMENT_GATEWAY_PUBLIC_KEY: config.paymentGatewayPublicKey,
        PAYMENT_GATEWAY_PRIVATE_KEY: config.paymentGatewayPrivateKey,
        PAYMENT_GATEWAY_EVENTS_SECRET: config.paymentGatewayEventsSecret,
        PAYMENT_GATEWAY_INTEGRITY_SECRET: config.paymentGatewayIntegritySecret,
        CHECKOUT_BASE_FEE_CENTS: config.checkoutBaseFeeCents,
        CHECKOUT_DELIVERY_FEE_CENTS: config.checkoutDeliveryFeeCents,
      },
    });

    dbSecret.grantRead(this.apiHandler);

    const lambdaIntegration = new integrations.HttpLambdaIntegration(
      'CheckoutLambdaIntegration',
      this.apiHandler,
    );

    this.httpApi = new apigwv2.HttpApi(this, 'CheckoutHttpApi', {
      apiName: `checkout-api-${config.environmentName}`,
      description: 'HTTPS REST API Gateway for NestJS Checkout Backend',
      defaultIntegration: lambdaIntegration,
    });

    this.apiOrigin = cdk.Fn.join('', [
      'https://',
      this.httpApi.apiId,
      '.execute-api.',
      cdk.Stack.of(this).region,
      '.amazonaws.com',
    ]);
    this.apiBaseUrl = `${this.apiOrigin}/api`;

    new cdk.CfnOutput(this, 'ApiOrigin', {
      value: this.apiOrigin,
      description: 'HTTPS origin of the Backend HTTP API Gateway',
    });

    new cdk.CfnOutput(this, 'ApiBaseUrl', {
      value: this.apiBaseUrl,
      description: 'Base URL for Frontend VITE_API_BASE_URL',
    });

    new cdk.CfnOutput(this, 'SwaggerDocsUrl', {
      value: `${this.apiBaseUrl}/docs`,
      description: 'Public Swagger / OpenAPI UI URL',
    });
  }
}
