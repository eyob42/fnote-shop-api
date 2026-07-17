import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateExpenseDto, purchasingUser: JwtPayload) {
    if (!purchasingUser.homeShop) {
      throw new NotFoundException('Reporting user has no assigned shop');
    }
    return this.prisma.expenseEntry.create({
      data: {
        shop: purchasingUser.homeShop,
        cycleId: dto.cycleId,
        category: dto.category,
        amount: dto.amount,
        note: dto.note,
        reportedById: purchasingUser.sub,
      },
    });
  }

  async findAll(filters: { cycleId?: string }) {
    return this.prisma.expenseEntry.findMany({
      where: filters,
      orderBy: { createdAt: 'desc' },
    });
  }
}
