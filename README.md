# Fnote Tguhan Shop API

Backend API for the ፍኖተ ትጉሃን Sunday School dual-shop POS system.  
Built with **NestJS · TypeScript · Prisma · PostgreSQL**.

---

## Features

- **JWT Authentication** — role-based access (Admin, Accounting, Purchasing, Seller) enforced via username prefix
- **Sales** — multi-item cart, server-computed prices, offline-first with automatic Ethiopian 15-day cycle resolution
- **FIFO Inventory** — per-shop stock tracking; negative stock allowed offline, discrepancy logged automatically
- **Sale Corrections** — admin can correct a posted sale (quantity up or down); stock and cash figures update atomically
- **Cash Handover** — seller cash collection recorded per cycle; variance audit created automatically on shortfall/overage
- **Cycle Management** — find-or-create cycles, summary with Net Profit (Sales − COGS − Expenses − Write-offs), lock with variance guard
- **Expenses & Write-offs** — full create/list endpoints per role
- **Audit Log** — all sensitive mutations recorded

---

## Requirements

- Node.js 20+
- PostgreSQL 14+

---

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env   # then fill in the values below
```

**.env variables required:**

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/fnote_shop"
JWT_SECRET="your_strong_secret_here"
```

```bash
# 3. Run database migrations
npx prisma migrate deploy

# 4. Seed initial users and products
npx ts-node prisma/seed.ts

# 5. Start the server
npm run start:dev      # development
npm run start:prod     # production (builds first with: npm run build)
```

---

## API Overview

| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | `/auth/login` | Any | Get JWT token |
| GET | `/products` | Any | List products |
| POST | `/products` | Admin | Create product |
| PATCH | `/products/:id/price` | Admin | Set selling price |
| POST | `/stock/receive` | Purchasing | Receive stock batch |
| GET | `/stock/on-hand` | Admin/Purchasing | Current stock levels |
| POST | `/sales` | Seller | Post a sale |
| GET | `/sales/:id` | Admin | Get sale detail |
| POST | `/sales/:id/correction` | Admin | Correct a posted sale |
| POST | `/cash-handovers` | Purchasing | Record cash handover |
| GET | `/cash-handovers` | Admin/Accounting | List handovers |
| PATCH | `/cash-handovers/variance/:id/resolve` | Accounting | Resolve variance |
| GET | `/cycles/:id/summary` | Admin/Accounting | Cycle profit summary |
| POST | `/expenses` | Purchasing | Record expense |
| POST | `/write-offs` | Purchasing | Record write-off |
| GET | `/discrepancies` | Admin | List inventory discrepancies |

---

## Project Structure

```
src/
├── auth/           # JWT strategy, guards, roles decorator
├── sales/          # Sales + corrections
├── products/       # Product management
├── stock/          # Stock receive + on-hand
├── cash-handover/  # Cash handover + variance audit
├── cycles/         # Cycle lifecycle + summary
├── expenses/       # Expense records
├── write-offs/     # Write-off records
├── discrepancies/  # Inventory discrepancy log
├── audit-log/      # Audit trail service
├── common/         # Ethiopian calendar utility
└── prisma/         # Prisma service
prisma/
├── schema.prisma   # Full data model
├── migrations/     # Database migrations
└── seed.ts         # Initial users and products
```

---

## Default Seed Credentials

| Username | Password | Role |
|----------|----------|------|
| admin.abebe | Admin@1234 | Admin |
| useracc.aster | Acc@12345 | Accounting |
| usergz.solomon | Purch@123 | Purchasing |
| shop.laygnaw | Sell@1234 | Seller |
| shop.tachnaw | Sell@5678 | Seller |

> Change all passwords after first login in production.
