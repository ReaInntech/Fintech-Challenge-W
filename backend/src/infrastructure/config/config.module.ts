import { Global, Module } from '@nestjs/common';
import { CHECKOUT_CONFIG_PORT } from '../../application/ports/outbound';
import { APP_CONFIG, AppConfig, loadAppConfig } from './app-config';

@Global()
@Module({
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: (): AppConfig => loadAppConfig(),
    },
    {
      provide: CHECKOUT_CONFIG_PORT,
      useFactory: (config: AppConfig) => config.checkout,
      inject: [APP_CONFIG],
    },
  ],
  exports: [APP_CONFIG, CHECKOUT_CONFIG_PORT],
})
export class AppConfigModule {}
