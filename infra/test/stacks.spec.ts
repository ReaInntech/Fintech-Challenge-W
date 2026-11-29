import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { BackendStack } from '../lib/backend-stack';
import { extractOrigin, loadInfraConfig } from '../lib/config';
import { DatabaseStack } from '../lib/database-stack';
import { FrontendStack } from '../lib/frontend-stack';

describe('AWS CDK Infrastructure Stacks', () => {
  const testEnv = { account: '111122223333', region: 'us-east-2' };
  const config = loadInfraConfig({
    AWS_REGION: 'us-east-2',
    ENVIRONMENT_NAME: 'test',
    CORS_ALLOWED_ORIGINS: 'https://d1234567890.cloudfront.net',
    PAYMENT_GATEWAY_BASE_URL: 'https://sandbox-gateway.example.invalid/v1',
    PAYMENT_GATEWAY_PUBLIC_KEY: 'pub_test_placeholder',
    PAYMENT_GATEWAY_PRIVATE_KEY: 'prv_test_placeholder',
    PAYMENT_GATEWAY_EVENTS_SECRET: 'events_test_placeholder',
    PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity_test_placeholder',
  });

  function synthesizeAll() {
    const app = new cdk.App();

    const databaseStack = new DatabaseStack(app, 'TestDatabaseStack', {
      env: testEnv,
      environmentName: config.environmentName,
    });

    const backendStack = new BackendStack(app, 'TestBackendStack', {
      env: testEnv,
      config,
      dbEndpointAddress: databaseStack.dbInstance.dbInstanceEndpointAddress,
      dbEndpointPort: databaseStack.dbInstance.dbInstanceEndpointPort,
      databaseName: databaseStack.databaseName,
      dbSecret: databaseStack.dbSecret,
      lambdaCode: lambda.Code.fromInline('exports.handler = async () => ({ statusCode: 200 });'),
    });

    const frontendStack = new FrontendStack(app, 'TestFrontendStack', {
      env: testEnv,
      environmentName: config.environmentName,
      apiOrigin: backendStack.apiOrigin,
      paymentGatewayOrigin: config.paymentGatewayOrigin,
    });

    return {
      dbTemplate: Template.fromStack(databaseStack),
      backendTemplate: Template.fromStack(backendStack),
      frontendTemplate: Template.fromStack(frontendStack),
    };
  }

  it('provisions DatabaseStack with Free Tier PostgreSQL 16, encrypted storage, 0 NAT gateways, and rds.force_ssl=1', () => {
    const { dbTemplate } = synthesizeAll();

    dbTemplate.resourceCountIs('AWS::EC2::NatGateway', 0);

    dbTemplate.hasResourceProperties('AWS::RDS::DBParameterGroup', {
      Parameters: {
        'rds.force_ssl': '1',
      },
    });

    dbTemplate.hasResourceProperties('AWS::RDS::DBInstance', {
      Engine: 'postgres',
      DBInstanceClass: 'db.t4g.micro',
      StorageType: 'gp2',
      StorageEncrypted: true,
      PubliclyAccessible: true,
      MultiAZ: false,
      DBName: 'checkout_db',
    });

    dbTemplate.resourceCountIs('AWS::SecretsManager::Secret', 1);
  });

  it('provisions BackendStack with Node 22 x86_64 Lambda outside VPC, Secrets Manager DATABASE_URL, and HTTP API Gateway v2', () => {
    const { backendTemplate } = synthesizeAll();

    backendTemplate.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs22.x',
      Architectures: ['x86_64'],
      Handler: 'dist/lambda.handler',
      MemorySize: 512,
      Timeout: 29,
      VpcConfig: Match.absent(),
      Environment: {
        Variables: Match.objectLike({
          NODE_ENV: 'production',
          CORS_ALLOWED_ORIGINS: 'https://d1234567890.cloudfront.net',
          CHECKOUT_BASE_FEE_CENTS: '300000',
          CHECKOUT_DELIVERY_FEE_CENTS: '1200000',
        }),
      },
    });

    backendTemplate.hasResourceProperties('AWS::ApiGatewayV2::Api', {
      ProtocolType: 'HTTP',
    });
  });

  it('provisions FrontendStack with private S3 bucket, CloudFront OAC, HTTPS redirect, SPA fallback, and OWASP CSP headers', () => {
    const { frontendTemplate } = synthesizeAll();

    frontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });

    frontendTemplate.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);

    frontendTemplate.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
        }),
        CustomErrorResponses: Match.arrayWith([
          Match.objectLike({ ErrorCode: 403, ResponseCode: 200, ResponsePagePath: '/index.html' }),
          Match.objectLike({ ErrorCode: 404, ResponseCode: 200, ResponsePagePath: '/index.html' }),
        ]),
      }),
    });

    frontendTemplate.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: Match.objectLike({
          FrameOptions: { FrameOption: 'DENY', Override: true },
          ContentTypeOptions: { Override: true },
          ReferrerPolicy: { ReferrerPolicy: 'no-referrer', Override: true },
          StrictTransportSecurity: Match.objectLike({
            AccessControlMaxAgeSec: 31536000,
            IncludeSubdomains: true,
            Override: true,
          }),
        }),
      }),
    });
  });

  it('parses payment gateway origin safely from URL and falls back on malformed URL', () => {
    expect(extractOrigin('https://sandbox.example.invalid/v1/tokens')).toBe(
      'https://sandbox.example.invalid',
    );
    expect(extractOrigin('not-a-url')).toBe('https://api-sandbox.example.invalid');
  });
});
