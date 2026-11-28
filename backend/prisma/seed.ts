import { PrismaClient } from '@prisma/client';

interface SeedProduct {
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: bigint;
  readonly imageUrl: string;
  readonly stock: number;
}

const SEED_PRODUCTS: readonly SeedProduct[] = [
  {
    sku: 'TECH-KB-001',
    name: 'Mechanical Wireless Keyboard',
    description:
      'Compact 75% hot-swappable mechanical keyboard with tactile switches, aluminum frame, and dual Bluetooth/USB-C connectivity.',
    priceInCents: 28900000n,
    imageUrl: '/images/products/tech-kb-001.svg',
    stock: 8,
  },
  {
    sku: 'TECH-HP-002',
    name: 'Active Noise-Canceling Headphones',
    description:
      'Over-ear studio headphones with hybrid active noise cancellation, 40-hour battery life, and multipoint pairing.',
    priceInCents: 34900000n,
    imageUrl: '/images/products/tech-hp-002.svg',
    stock: 12,
  },
  {
    sku: 'TECH-SW-003',
    name: 'Smart Fitness Watch Pro',
    description:
      'AMOLED GPS smartwatch with continuous heart-rate monitoring, sleep insights, and 5 ATM water resistance.',
    priceInCents: 21900000n,
    imageUrl: '/images/products/tech-sw-003.svg',
    stock: 5,
  },
  {
    sku: 'TECH-MS-004',
    name: 'Ergonomic Vertical Mouse',
    description:
      'Precision wireless vertical mouse engineered to reduce wrist strain, with adjustable 4000 DPI sensor and silent clicks.',
    priceInCents: 8900000n,
    imageUrl: '/images/products/tech-ms-004.svg',
    stock: 15,
  },
  {
    sku: 'TECH-DK-005',
    name: 'USB-C 8-in-1 Docking Hub',
    description:
      'Portable aluminum USB-C hub with 4K HDMI output, 100W power delivery pass-through, Gigabit Ethernet, and SD card reader.',
    priceInCents: 15900000n,
    imageUrl: '/images/products/tech-dk-005.svg',
    stock: 2,
  },
];

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Idempotent catalog seed: `update` intentionally omits `stock` so re-running
  // the seed refreshes product metadata without resetting live sold inventory.
  for (const product of SEED_PRODUCTS) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {
        name: product.name,
        description: product.description,
        priceInCents: product.priceInCents,
        imageUrl: product.imageUrl,
      },
      create: {
        sku: product.sku,
        name: product.name,
        description: product.description,
        priceInCents: product.priceInCents,
        imageUrl: product.imageUrl,
        stock: product.stock,
      },
    });
  }

  const totalProducts = await prisma.product.count();
  console.log(`Seeded ${SEED_PRODUCTS.length} catalog products (total in DB: ${totalProducts}).`);
}

main()
  .catch((error: unknown) => {
    console.error('Failed to seed database:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
