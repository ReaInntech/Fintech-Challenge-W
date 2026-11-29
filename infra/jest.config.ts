import type { Config } from 'jest';

const config: Config = {
  testEnvironment: 'node',
  rootDir: '.',
  testRegex: 'test/.*\\.spec\\.ts$',
  modulePathIgnorePatterns: ['<rootDir>/cdk.out', '<rootDir>/.staging', '<rootDir>/dist'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
  },
};

export default config;
