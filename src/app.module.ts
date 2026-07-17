import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { StockModule } from './stock/stock.module';
import { SalesModule } from './sales/sales.module';
import { CashHandoverModule } from './cash-handover/cash-handover.module';
import { CyclesModule } from './cycles/cycles.module';
import { WriteOffsModule } from './write-offs/write-offs.module';
import { ExpensesModule } from './expenses/expenses.module';
import { DiscrepanciesModule } from './discrepancies/discrepancies.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditLogModule,
    AuthModule,
    UsersModule,
    ProductsModule,
    StockModule,
    SalesModule,
    CashHandoverModule,
    CyclesModule,
    WriteOffsModule,
    ExpensesModule,
    DiscrepanciesModule,
  ],
})
export class AppModule {}
