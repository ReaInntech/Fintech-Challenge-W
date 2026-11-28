import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export interface FrontendStackProps extends cdk.StackProps {
  readonly environmentName: string;
  readonly apiOrigin: string;
  readonly paymentGatewayOrigin: string;
}

export class FrontendStack extends cdk.Stack {
  public readonly siteBucket: s3.Bucket;
  public readonly distribution: cloudfront.Distribution;
  public readonly responseHeadersPolicy: cloudfront.ResponseHeadersPolicy;
  public readonly frontendUrl: string;

  public constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    this.siteBucket = new s3.Bucket(this, 'CheckoutFrontendBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Strict OWASP security headers policy with explicit connect-src allowing both
    // our HTTPS Backend API Gateway and the external Payment Gateway for direct tokenization.
    const contentSecurityPolicy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      `connect-src 'self' ${props.apiOrigin} ${props.paymentGatewayOrigin}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');

    this.responseHeadersPolicy = new cloudfront.ResponseHeadersPolicy(
      this,
      'CheckoutOwaspHeadersPolicy',
      {
        responseHeadersPolicyName: `checkout-owasp-headers-${props.environmentName}`,
        comment: 'OWASP security headers for the Checkout SPA',
        securityHeadersBehavior: {
          strictTransportSecurity: {
            accessControlMaxAge: cdk.Duration.days(365),
            includeSubdomains: true,
            preload: true,
            override: true,
          },
          contentTypeOptions: { override: true },
          frameOptions: {
            frameOption: cloudfront.HeadersFrameOption.DENY,
            override: true,
          },
          referrerPolicy: {
            referrerPolicy: cloudfront.HeadersReferrerPolicy.NO_REFERRER,
            override: true,
          },
          xssProtection: {
            protection: true,
            modeBlock: true,
            override: true,
          },
          contentSecurityPolicy: {
            contentSecurityPolicy,
            override: true,
          },
        },
      },
    );

    this.distribution = new cloudfront.Distribution(this, 'CheckoutFrontendDistribution', {
      comment: `Checkout SPA CloudFront distribution (${props.environmentName})`,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
        compress: true,
        responseHeadersPolicy: this.responseHeadersPolicy,
      },
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(1),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(1),
        },
      ],
    });

    this.frontendUrl = `https://${this.distribution.distributionDomainName}`;

    new cdk.CfnOutput(this, 'FrontendBucketName', {
      value: this.siteBucket.bucketName,
      description: 'Private S3 bucket hosting built Frontend SPA assets',
    });

    new cdk.CfnOutput(this, 'CloudFrontDistributionId', {
      value: this.distribution.distributionId,
      description: 'CloudFront distribution ID for cache invalidation',
    });

    new cdk.CfnOutput(this, 'FrontendUrl', {
      value: this.frontendUrl,
      description: 'Public HTTPS URL of the Checkout SPA',
    });
  }
}
