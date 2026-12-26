import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../prisma/generated/client";

const createPrismaClient = () => {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({
    adapter,
    omit: {
      user: { oneTimePassword: true, oneTimePasswordUntil: true },
      class: { attendanceReport: true },
      assignmentConfig: { exercise: true },
      attachment: { paper: true },
      submission: { sitting: true },
      question: { answer: true },
      course: { outcomes: true },
    },
  });
};

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Db = typeof db;
