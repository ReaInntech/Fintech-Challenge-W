import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';

export interface DatabaseStackProps extends cdk.StackProps {
  readonly environmentName: string;
}

export class DatabaseStack extends cdk.Stack {
  public readonly dbInstance: rds.DatabaseInstance;
  public readonly dbSecret: secretsmanager.ISecret;
  public readonly databaseName = 'checkout_db';

  public constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    // Public-only VPC with 0 NAT Gateways ($0 NAT cost per ADR-008/ADR-027).
    // All database connections enforce TLS (rds.force_ssl = 1) + strong Secrets Manager credentials.
    const vpc = new ec2.Vpc(this, 'CheckoutDatabaseVpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
      ],
    });

    const dbSecurityGroup = new ec2.SecurityGroup(this, 'CheckoutDbSecurityGroup', {
      vpc,
      description: 'Allow TLS-enforced PostgreSQL access on port 5432 for external Lambda API',
      allowAllOutbound: false,
    });

    dbSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(5432),
      'PostgreSQL TLS-only access (rds.force_ssl=1)',
    );

    const engine = rds.DatabaseInstanceEngine.postgres({
      version: rds.PostgresEngineVersion.VER_16,
    });

    const parameterGroup = new rds.ParameterGroup(this, 'CheckoutDbParameterGroup', {
      engine,
      description: 'Enforce mandatory SSL/TLS connections for PostgreSQL 16',
      parameters: {
        'rds.force_ssl': '1',
      },
    });

    // Exclude URL-reserved characters so dynamic DATABASE_URL assembly never breaks URI parsing.
    const credentials = rds.Credentials.fromGeneratedSecret('checkout_admin', {
      secretName: `checkout/${props.environmentName}/db-credentials`,
      excludeCharacters: '/@" \\\'%:#?[]&+=`^~',
    });

    this.dbInstance = new rds.DatabaseInstance(this, 'CheckoutPostgresInstance', {
      engine,
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [dbSecurityGroup],
      publiclyAccessible: true,
      credentials,
      databaseName: this.databaseName,
      parameterGroup,
      allocatedStorage: 20,
      maxAllocatedStorage: 30,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      multiAz: false,
      backupRetention: cdk.Duration.days(1),
      deletionProtection: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    if (!this.dbInstance.secret) {
      throw new Error(
        'Expected RDS DatabaseInstance to provision a managed Secrets Manager secret',
      );
    }
    this.dbSecret = this.dbInstance.secret;

    new cdk.CfnOutput(this, 'DbEndpoint', {
      value: this.dbInstance.dbInstanceEndpointAddress,
      description: 'RDS PostgreSQL hostname',
    });

    new cdk.CfnOutput(this, 'DbPort', {
      value: this.dbInstance.dbInstanceEndpointPort,
      description: 'RDS PostgreSQL TCP port',
    });

    new cdk.CfnOutput(this, 'DbName', {
      value: this.databaseName,
      description: 'PostgreSQL database name',
    });

    new cdk.CfnOutput(this, 'DbSecretArn', {
      value: this.dbSecret.secretArn,
      description: 'Secrets Manager ARN holding RDS master credentials',
    });
  }
}
