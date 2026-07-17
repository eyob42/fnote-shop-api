import { UserRole } from '@prisma/client';

/**
 * Single source of truth for the username-prefix → role mapping.
 * Used in AuthService (login enforcement) and UsersService (creation enforcement).
 * Keeping it here means both can never drift apart.
 *
 *   admin.*   → ADMIN
 *   useracc.* → ACCOUNTING
 *   usergz.*  → PURCHASING
 *   shop.*    → SELLER
 */
export const USERNAME_PREFIX_ROLE_MAP: Record<string, UserRole> = {
  'admin.': UserRole.ADMIN,
  'useracc.': UserRole.ACCOUNTING,
  'usergz.': UserRole.PURCHASING,
  'shop.': UserRole.SELLER,
};
