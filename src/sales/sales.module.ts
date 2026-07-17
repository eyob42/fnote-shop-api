import { Module } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { CyclesModule } from '../cycles/cycles.module';
import { CashHandoverModule } from '../cash-handover/cash-handover.module';

@Module({
  imports: [CyclesModule, CashHandoverModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
