import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  // Only ever INSERTs. No update/delete method exists on this service on purpose —
  // true immutability is additionally enforced at the DB grant level (see schema.prisma NOTE).
  async record(params: {
    performedById: string;
    entityType: string;
    entityId: string;
    action: string;
    details: string;
  }) {
    return this.prisma.auditLog.create({ data: params });
  }
}
