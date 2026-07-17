import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWriteOffDto } from './dto/create-write-off.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';

@Injectable()
export class WriteOffsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateWriteOffDto, purchasingUser: JwtPayload) {
    const batch = await this.prisma.stockBatch.findUnique({ where: { id: dto.stockBatchId } });
    if (!batch) throw new NotFoundException('Stock batch not found');
    if (dto.quantity > batch.quantityRemaining) {
      throw new BadRequestException(
        'Write-off quantity exceeds batch quantityRemaining — verify the physical count first',
      );
    }

    const costImpact = batch.unitCost.mul(dto.quantity);

    return this.prisma.$transaction(async (tx) => {
      const writeOff = await tx.inventoryWriteOff.create({
        data: {
          stockBatchId: dto.stockBatchId,
          shop: batch.shop,
          quantity: dto.quantity,
          reason: dto.reason,
          note: dto.note,
          costImpact,
          reportedById: purchasingUser.sub,
          cycleId: dto.cycleId,
        },
      });

      await tx.stockBatch.update({
        where: { id: dto.stockBatchId },
        data: { quantityRemaining: { decrement: dto.quantity } },
      });

      return writeOff;
    });
  }

  async findAll(filters: { cycleId?: string }) {
    return this.prisma.inventoryWriteOff.findMany({
      where: filters,
      include: { stockBatch: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
}
