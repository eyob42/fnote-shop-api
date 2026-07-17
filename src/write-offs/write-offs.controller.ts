import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { WriteOffsService } from './write-offs.service';
import { CreateWriteOffDto } from './dto/create-write-off.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('write-offs')
export class WriteOffsController {
  constructor(private readonly writeOffsService: WriteOffsService) {}

  @Post()
  @Roles(UserRole.PURCHASING)
  create(@Body() dto: CreateWriteOffDto, @CurrentUser() user: JwtPayload) {
    return this.writeOffsService.create(dto, user);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.ACCOUNTING, UserRole.PURCHASING)
  findAll(@Query('cycleId') cycleId?: string) {
    return this.writeOffsService.findAll({ cycleId });
  }
}
