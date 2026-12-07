import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const users = [
    { name: "Reception Desk", email: "reception@clinic.test", role: "RECEPTIONIST" },
    { name: "Dr. Amina Juma", email: "amina@clinic.test", role: "DOCTOR" },
    { name: "Dr. Peter Mushi", email: "peter@clinic.test", role: "DOCTOR" },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: await bcrypt.hash("Password123!", 10) },
    });
  }
  console.log("Seeded demo users (password for all: Password123!)");
}

main().finally(() => prisma.$disconnect());
