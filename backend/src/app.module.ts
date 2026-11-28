import { Module } from '@nestjs/common';
import { PersistenceModule } from './infrastructure/persistence/prisma';

@Module({
  imports: [PersistenceModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
