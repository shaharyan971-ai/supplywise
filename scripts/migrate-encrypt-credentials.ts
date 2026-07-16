/**
 * One-time migration script: encrypts existing plaintext Integration credentials.
 *
 * Usage:
 *   CREDENTIALS_ENCRYPTION_KEY=<64-hex-chars> tsx scripts/migrate-encrypt-credentials.ts
 *
 * Safe to run multiple times — skips already-encrypted rows.
 */

import { PrismaClient } from "@prisma/client";
import { encryptCredentials, isEncryptedPayload } from "../packages/utils/src/crypto";

const key = process.env.CREDENTIALS_ENCRYPTION_KEY;
if (!key || key.length !== 64) {
  console.error("CREDENTIALS_ENCRYPTION_KEY must be a 64-character hex string");
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const integrations = await prisma.integration.findMany({
    select: { id: true, credentials: true, source: true },
  });

  let migrated = 0;
  let skipped = 0;

  for (const integration of integrations) {
    if (isEncryptedPayload(integration.credentials)) {
      skipped++;
      continue;
    }

    const encrypted = encryptCredentials(integration.credentials, key!);
    await prisma.integration.update({
      where: { id: integration.id },
      data: { credentials: encrypted },
    });
    migrated++;
    console.log(`Encrypted credentials for integration ${integration.id} (${integration.source})`);
  }

  console.log(`\nDone: ${migrated} migrated, ${skipped} already encrypted`);
}

main()
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
