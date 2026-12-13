import { Module } from '@nestjs/common';
import { CafeteriaController } from './cafeteria.controller';

@Module({
  controllers: [CafeteriaController],
})
export class CafeteriaModule {}
