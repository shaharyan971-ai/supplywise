import { PrismaClient } from "@prisma/client";

async function run() {
  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.findMany({
      include: { organization: true },
    });
    console.log(`Found ${users.length} users in the database:`);
    for (const u of users) {
      console.log(`- Email: ${u.email} | Role: ${u.role} | ClerkID: ${u.clerkId} | Org: ${u.organization.name}`);
    }
  } catch (err) {
    console.error("Failed to query users:", err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
