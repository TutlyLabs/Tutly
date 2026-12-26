import type { Db } from "@tutly/db";

type Row = Record<string, unknown>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "AND") {
      return (condition as Row[]).every((part) => matches(row, part));
    }
    if (key === "OR") {
      return (condition as Row[]).some((part) => matches(row, part));
    }
    const value = row[key];
    if (
      condition === null ||
      typeof condition !== "object" ||
      condition instanceof Date
    ) {
      return value === condition;
    }
    return Object.entries(condition).every(([op, operand]) => {
      if (op === "equals") return value === operand;
      if (op === "in") return (operand as unknown[]).includes(value);
      if (op === "lt") return (value as Date) < (operand as Date);
      if (op === "gt") return (value as Date) > (operand as Date);
      if (op === "not") return (value ?? null) !== operand;
      if (op === "mode") return true;
      throw new Error(`Unsupported operator: ${op}`);
    });
  });
}

function table(rows: Row[], related: (row: Row) => Row) {
  const find = (where?: Row) => rows.filter((row) => matches(row, where));
  const update = (row: Row, data: Row) => related(Object.assign(row, data));

  return {
    findFirst: async (args: { where?: Row } = {}) => {
      const row = find(args.where)[0];
      return row ? related(row) : null;
    },
    findUnique: async (args: { where: Row }) => {
      const row = find(args.where)[0];
      return row ? related(row) : null;
    },
    findMany: async (args: { where?: Row } = {}) =>
      find(args.where).map(related),
    count: async (args: { where?: Row } = {}) => find(args.where).length,
    create: async ({ data }: { data: Row }) => {
      const row = { ...data };
      rows.push(row);
      return related(row);
    },
    update: async ({ where, data }: { where: Row; data: Row }) =>
      update(find(where)[0]!, data),
    updateMany: async ({ where, data }: { where?: Row; data: Row }) => {
      const found = find(where);
      found.forEach((row) => update(row, data));
      return { count: found.length };
    },
    delete: async ({ where }: { where: Row }) => {
      const row = find(where)[0]!;
      rows.splice(rows.indexOf(row), 1);
      return row;
    },
    deleteMany: async ({ where }: { where?: Row } = {}) => {
      const found = find(where);
      found.forEach((row) => rows.splice(rows.indexOf(row), 1));
      return { count: found.length };
    },
  };
}

/** Just enough Prisma for better-auth's adapter to run without a database. */
export function createMemoryDb(seed: {
  user: Row[];
  account?: Row[];
  organizationDomain?: Row[];
}) {
  const rows: Record<string, Row[]> = {
    user: seed.user.map((user) => ({
      organization: null,
      organizationId: null,
      adminForCourses: [],
      disabledAt: null,
      banned: false,
      lastSeen: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      isEmailVerified: true,
      ...user,
    })),
    account: [...(seed.account ?? [])],
    session: [],
    verification: [],
    organizationDomain: [...(seed.organizationDomain ?? [])],
  };
  const withUser = (row: Row) => ({
    ...row,
    user: rows.user!.find((user) => user.id === row.userId) ?? null,
  });
  const same = (row: Row) => ({ ...row });
  const user = table(rows.user!, same);

  return {
    rows,
    db: {
      user,
      // The auth config names this model "User".
      User: user,
      account: table(rows.account!, withUser),
      session: table(rows.session!, withUser),
      verification: table(rows.verification!, same),
      organizationDomain: table(rows.organizationDomain!, same),
    } as unknown as Db,
  };
}
