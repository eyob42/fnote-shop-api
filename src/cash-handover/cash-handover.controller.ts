import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { CashHandoverService } from './cash-handover.service';
import { CreateHandoverDto } from './dto/create-handover.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cash-handovers')
export class CashHandoverController {
  constructor(private readonly cashHandoverService: CashHandoverService) {}

  @Post()
  @Roles(UserRole.PURCHASING)
  create(@Body() dto: CreateHandoverDto, @CurrentUser() user: JwtPayload) {
    return this.cashHandoverService.createHandover(dto, user);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING)
  findAll(@Query('cycleId') cycleId?: string) {
    return this.cashHandoverService.findAll({ cycleId });
  }

  @Patch('variance/:id/resolve')
  @Roles(UserRole.ACCOUNTING)
  resolveVariance(
    @Param('id') id: string,
    @Body('note') note: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.cashHandoverService.resolveVariance(id, user.sub, note);
  }
}
