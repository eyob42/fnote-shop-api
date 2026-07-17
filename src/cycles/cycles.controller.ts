import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { CyclesService } from './cycles.service';
import { UserRole } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cycles')
export class CyclesController {
  constructor(private readonly cyclesService: CyclesService) {}

  @Get()
  findAll() {
    return this.cyclesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.cyclesService.findOne(id);
  }

  @Get(':id/summary')
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING)
  getSummary(@Param('id') id: string) {
    return this.cyclesService.computeCycleSummary(id);
  }

  @Patch(':id/pending-approval')
  @Roles(UserRole.ACCOUNTING, UserRole.ADMIN)
  markPendingApproval(@Param('id') id: string) {
    return this.cyclesService.markPendingApproval(id);
  }

  @Patch(':id/lock')
  @Roles(UserRole.ACCOUNTING)
  lockCycle(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.cyclesService.lockCycle(id, user.sub);
  }
}
