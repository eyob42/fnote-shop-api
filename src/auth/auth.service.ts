import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './jwt-payload.interface';
import { UserRole } from '@prisma/client';
import { USERNAME_PREFIX_ROLE_MAP } from './username-prefix.constant';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private assertPrefixMatchesRole(username: string, role: UserRole) {
    const prefix = Object.keys(USERNAME_PREFIX_ROLE_MAP).find((p) => username.startsWith(p));
    if (!prefix || USERNAME_PREFIX_ROLE_MAP[prefix] !== role) {
      throw new UnauthorizedException('Username prefix does not match assigned role');
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    this.assertPrefixMatchesRole(user.username, user.role);

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      homeShop: user.homeShop,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        homeShop: user.homeShop,
      },
    };
  }
}
