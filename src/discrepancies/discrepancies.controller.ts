import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { DiscrepancySeverity, DiscrepancyStatus, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { DiscrepanciesService } from './discrepancies.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('discrepancies')
export class DiscrepanciesController {
  constructor(private readonly discrepanciesService: DiscrepanciesService) {}

  @Get()
  findAll(
    @Query('status') status?: DiscrepancyStatus,
    @Query('severity') severity?: DiscrepancySeverity,
  ) {
    return this.discrepanciesService.findAll({ status, severity });
  }

  @Patch(':id/review')
  review(
    @Param('id') id: string,
    @Body('resolve') resolve: boolean,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.discrepanciesService.review(id, user.sub, !!resolve);
  }
}
