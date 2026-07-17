/**
 * Seed script — bootstraps the minimum data needed to start using the system:
 *   - One user per role (admin, accounting, purchasing, 2× sellers — one per shop)
 *   - A handful of starter products
 *
 * Run with:
 *   npx ts-node prisma/seed.ts
 *
 * Safe to re-run: uses upsert on username/name so it won't duplicate rows.
 * Passwords are intentionally weak defaults — change them after first login.
 */

import { PrismaClient, ShopLocation, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SALT_ROUNDS = 12;

async function hashPassword(plain: string) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

async function seedUsers() {
  const users = [
    {
      username: 'admin.abebe',
      fullName: 'Abebe Girma',
      role: UserRole.ADMIN,
      homeShop: null,
      password: 'Admin@1234',
    },
    {
      username: 'useracc.aster',
      fullName: 'Aster Bekele',
      role: UserRole.ACCOUNTING,
      homeShop: null,
      password: 'Acc@12345',
    },
    {
      username: 'usergz.solomon',
      fullName: 'Solomon Tesfaye',
      role: UserRole.PURCHASING,
      homeShop: null,
      password: 'Purch@123',
    },
    {
      username: 'shop.laygnaw',
      fullName: 'Seller Laygnaw',
      role: UserRole.SELLER,
      homeShop: ShopLocation.LAYGNAW,
      password: 'Sell@1234',
    },
    {
      username: 'shop.tachnaw',
      fullName: 'Seller Tachnaw',
      role: UserRole.SELLER,
      homeShop: ShopLocation.TACHNAW,
      password: 'Sell@5678',
    },
  ];

  for (const u of users) {
    const passwordHash = await hashPassword(u.password);
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        fullName: u.fullName,
        role: u.role,
        homeShop: u.homeShop,
        passwordHash,
        isActive: true,
      },
    });
    console.log(`  ✔ User: ${u.username} (${u.role})`);
  }
}

async function seedProducts() {
  const products = [
    { name: 'ደፍተር / Notebook', unit: 'piece' },
    { name: 'እስክሪብቶ / Pen', unit: 'piece' },
    { name: 'እርሳስ / Pencil', unit: 'piece' },
    { name: 'ሩዝ / Rice', unit: 'kg' },
    { name: 'ዘይት / Oil', unit: 'liter' },
    { name: 'ስኳር / Sugar', unit: 'kg' },
    { name: 'ሻሂ / Tea', unit: 'packet' },
    { name: 'ቡና / Coffee', unit: 'kg' },
    { name: 'ሳሙና / Soap', unit: 'piece' },
    { name: 'ጨው / Salt', unit: 'kg' },
  ];

  for (const p of products) {
    const existing = await prisma.product.findFirst({
      where: { name: { equals: p.name, mode: 'insensitive' } },
    });
    if (!existing) {
      await prisma.product.create({ data: p });
      console.log(`  ✔ Product: ${p.name}`);
    } else {
      console.log(`  – Product already exists: ${p.name}`);
    }
  }
}

async function main() {
  console.log('\n🌱 Seeding database...\n');

  console.log('Users:');
  await seedUsers();

  console.log('\nProducts:');
  await seedProducts();

  console.log('\n✅ Seed complete.\n');
  console.log('Default credentials (change after first login):');
  console.log('  admin.abebe       / Admin@1234');
  console.log('  useracc.aster     / Acc@12345');
  console.log('  usergz.solomon    / Purch@123');
  console.log('  shop.laygnaw      / Sell@1234');
  console.log('  shop.tachnaw      / Sell@5678');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
