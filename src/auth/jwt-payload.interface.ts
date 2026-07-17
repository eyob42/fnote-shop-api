import { ShopLocation, UserRole } from '@prisma/client';

// Everything a guard needs is embedded in the token itself —
// no DB lookup required to authorize a request (stateless, offline-friendly).
export interface JwtPayload {
  sub: string; // userId
  username: string;
  role: UserRole;
  homeShop: ShopLocation | null;
}
