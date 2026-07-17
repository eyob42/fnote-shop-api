import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { CreateUserDto } from './dto/create-user.dto';
import { JwtPayload } from '../auth/jwt-payload.interface';
import { UserRole } from '@prisma/client';
import { USERNAME_PREFIX_ROLE_MAP } from '../auth/username-prefix.constant';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private validateUsernamePrefix(username: string, role: UserRole) {
    const prefix = Object.keys(USERNAME_PREFIX_ROLE_MAP).find((p) => username.startsWith(p));
    if (!prefix || USERNAME_PREFIX_ROLE_MAP[prefix] !== role) {
      const expected = Object.entries(USERNAME_PREFIX_ROLE_MAP)
        .filter(([, r]) => r === role)
        .map(([p]) => p)
        .join('');
      throw new ConflictException(
        `Username for role ${role} must start with "${expected}" (got "${username}")`,
      );
    }
  }

  async create(dto: CreateUserDto, adminUser: JwtPayload) {
    this.validateUsernamePrefix(dto.username, dto.role);

    const existing = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (existing) throw new ConflictException(`Username "${dto.username}" is already taken`);

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        role: dto.role,
        fullName: dto.fullName,
        homeShop: dto.homeShop ?? null,
        passwordHash,
        isActive: dto.isActive ?? true,
      },
      select: {
        id: true,
        username: true,
        role: true,
        fullName: true,
        homeShop: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.auditLog.record({
      performedById: adminUser.sub,
      entityType: 'User',
      entityId: user.id,
      action: 'USER_CREATED',
      details: `User "${user.username}" (${user.role}) created by admin.`,
    });

    return user;
  }

  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        username: true,
        role: true,
        fullName: true,
        homeShop: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        role: true,
        fullName: true,
        homeShop: true,
        isActive: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async deactivate(id: string, adminUser: JwtPayload) {
    const user = await this.findOne(id);

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
      select: { id: true, username: true, isActive: true },
    });

    await this.auditLog.record({
      performedById: adminUser.sub,
      entityType: 'User',
      entityId: id,
      action: 'USER_DEACTIVATED',
      details: `User "${user.username}" deactivated by admin.`,
    });

    return updated;
  }
}
