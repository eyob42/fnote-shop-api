import { Module } from '@nestjs/common';
import { CashHandoverService } from './cash-handover.service';
import { CashHandoverController } from './cash-handover.controller';

@Module({
  controllers: [CashHandoverController],
  providers: [CashHandoverService],
  exports: [CashHandoverService],
})
export class CashHandoverModule {}
