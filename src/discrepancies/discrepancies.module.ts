import { Module } from '@nestjs/common';
import { DiscrepanciesService } from './discrepancies.service';
import { DiscrepanciesController } from './discrepancies.controller';

@Module({
  controllers: [DiscrepanciesController],
  providers: [DiscrepanciesService],
  exports: [DiscrepanciesService],
})
export class DiscrepanciesModule {}
