import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");
const optDate = dateStr.nullable().optional().transform((v) => v ?? null);
const optNum = z.number().finite().nullable().optional().transform((v) => v ?? null);

const petInput = z.object({
  name: z.string().trim().min(1, "请填宠物名字").max(30),
  species: z.string().trim().min(1).max(20),
  breed: z.string().trim().max(40).default(""),
  gender: z.string().trim().max(10).default(""),
  birthDate: optDate,
  adoptDate: optDate,
  weightKg: optNum,
  color: z.string().trim().max(20).default("#0f766e"),
  emoji: z.string().trim().min(1).max(8).default("🐱"),
  notes: z.string().trim().max(500).default(""),
});

const healthInput = z.object({
  petId: z.number().int().positive(),
  kind: z.string().trim().min(1).max(20),
  title: z.string().trim().min(1, "请填项目名称").max(80),
  date: dateStr,
  nextDate: optDate,
  intervalDays: z.number().int().min(1).max(3650).nullable().optional().transform((v) => v ?? null),
  place: z.string().trim().max(80).default(""),
  cost: optNum,
  notes: z.string().trim().max(500).default(""),
});

const supplyInput = z.object({
  petId: z.number().int().positive().nullable().optional().transform((v) => v ?? null),
  name: z.string().trim().min(1, "请填用品名称").max(60),
  category: z.string().trim().min(1).max(20),
  stockQty: z.number().finite().min(0),
  unit: z.string().trim().min(1).max(10),
  dailyUse: optNum,
  lowThreshold: optNum,
  expiryDate: optDate,
  price: optNum,
  notes: z.string().trim().max(500).default(""),
});

const diaryInput = z.object({
  petId: z.number().int().positive(),
  date: dateStr,
  weightKg: optNum,
  mood: z.string().trim().max(20).default(""),
  appetite: z.string().trim().max(20).default(""),
  content: z.string().trim().max(1000).default(""),
});

const ok = z.object({ ok: z.literal(true) });
const idRes = z.object({ id: z.number() });

export const Actions = {
  getState: defineAction({
    description: "读取全部宠物、健康记录、用品库存与日记。",
    request: z.object({}),
    response: z.object({
      pets: z.array(z.object({
        id: z.number(), name: z.string(), species: z.string(), breed: z.string(), gender: z.string(),
        birthDate: z.string().nullable(), adoptDate: z.string().nullable(), weightKg: z.number().nullable(),
        color: z.string(), emoji: z.string(), notes: z.string(),
      })),
      health: z.array(z.object({
        id: z.number(), petId: z.number(), kind: z.string(), title: z.string(), date: z.string(),
        nextDate: z.string().nullable(), intervalDays: z.number().nullable(), place: z.string(),
        cost: z.number().nullable(), notes: z.string(),
      })),
      supplies: z.array(z.object({
        id: z.number(), petId: z.number().nullable(), name: z.string(), category: z.string(),
        stockQty: z.number(), unit: z.string(), dailyUse: z.number().nullable(),
        lowThreshold: z.number().nullable(), expiryDate: z.string().nullable(),
        price: z.number().nullable(), notes: z.string(), updatedAt: z.string(),
      })),
      diary: z.array(z.object({
        id: z.number(), petId: z.number(), date: z.string(), weightKg: z.number().nullable(),
        mood: z.string(), appetite: z.string(), content: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const pets = await db.select().from(schema.pets).orderBy(asc(schema.pets.id));
      const health = await db.select().from(schema.healthRecords).orderBy(desc(schema.healthRecords.date), desc(schema.healthRecords.id));
      const supplies = await db.select().from(schema.supplies).orderBy(asc(schema.supplies.category), asc(schema.supplies.id));
      const diary = await db.select().from(schema.diaryEntries).orderBy(desc(schema.diaryEntries.date), desc(schema.diaryEntries.id));
      return {
        pets: pets.map(({ createdAt: _c, ...p }) => p),
        health: health.map(({ createdAt: _c, ...h }) => h),
        supplies: supplies.map((s) => ({ ...s, updatedAt: s.updatedAt.toISOString() })),
        diary: diary.map(({ createdAt: _c, ...d }) => d),
      };
    },
  }),

  addPet: defineAction({
    description: "添加一只宠物档案。",
    request: petInput, response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.pets).values(args).returning({ id: schema.pets.id });
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  updatePet: defineAction({
    description: "修改宠物档案。",
    request: petInput.extend({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id, ...args }): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.pets).set(args).where(eq(schema.pets.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deletePet: defineAction({
    description: "删除宠物及其健康记录和日记（用品转为通用）。",
    request: z.object({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id }): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.healthRecords).where(eq(schema.healthRecords.petId, id)),
        db.delete(schema.diaryEntries).where(eq(schema.diaryEntries.petId, id)),
        db.update(schema.supplies).set({ petId: null }).where(eq(schema.supplies.petId, id)),
        db.delete(schema.pets).where(eq(schema.pets.id, id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addHealth: defineAction({
    description: "添加一条疫苗、驱虫、就医等健康记录，可设下次日期与周期。",
    request: healthInput, response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.healthRecords).values(args).returning({ id: schema.healthRecords.id });
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  updateHealth: defineAction({
    description: "修改一条健康记录。",
    request: healthInput.extend({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id, ...args }): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.healthRecords).set(args).where(eq(schema.healthRecords.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deleteHealth: defineAction({
    description: "删除一条健康记录。",
    request: z.object({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id }): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.healthRecords).where(eq(schema.healthRecords.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  completeReminder: defineAction({
    description: "把一条到期提醒标记为今天已完成，并按周期生成下一次日期。",
    request: z.object({ id: z.number().int().positive(), today: dateStr }), response: idRes,
    async handler(ctx, { id, today }) {
      const db = ctx.db<typeof schema>();
      const [src] = await db.select().from(schema.healthRecords).where(eq(schema.healthRecords.id, id));
      if (!src) throw new Error("记录不存在");
      let nextDate: string | null = null;
      if (src.intervalDays) {
        const d = new Date(`${today}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + src.intervalDays);
        nextDate = d.toISOString().slice(0, 10);
      }
      const [row] = await db.insert(schema.healthRecords).values({
        petId: src.petId, kind: src.kind, title: src.title, date: today,
        nextDate, intervalDays: src.intervalDays, place: src.place, cost: null, notes: src.notes,
      }).returning({ id: schema.healthRecords.id });
      if (!row) throw new Error("操作失败，请重试");
      // Clear the old reminder so it no longer shows as due.
      await db.update(schema.healthRecords).set({ nextDate: null }).where(eq(schema.healthRecords.id, id));
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  addSupply: defineAction({
    description: "添加粮食或用品库存，可设每日用量估算可用天数。",
    request: supplyInput, response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.supplies).values({ ...args, updatedAt: new Date() }).returning({ id: schema.supplies.id });
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  updateSupply: defineAction({
    description: "修改粮食或用品库存。",
    request: supplyInput.extend({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id, ...args }): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.supplies).set({ ...args, updatedAt: new Date() }).where(eq(schema.supplies.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deleteSupply: defineAction({
    description: "删除一条用品库存。",
    request: z.object({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id }): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.supplies).where(eq(schema.supplies.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  adjustStock: defineAction({
    description: "增减用品库存数量（补货为正、消耗为负），不低于 0。",
    request: z.object({ id: z.number().int().positive(), delta: z.number().finite() }),
    response: z.object({ stockQty: z.number() }),
    async handler(ctx, { id, delta }) {
      const db = ctx.db<typeof schema>();
      const [src] = await db.select().from(schema.supplies).where(eq(schema.supplies.id, id));
      if (!src) throw new Error("用品不存在");
      const stockQty = Math.max(0, Math.round((src.stockQty + delta) * 100) / 100);
      await db.update(schema.supplies).set({ stockQty, updatedAt: new Date() }).where(eq(schema.supplies.id, id));
      ctx.invalidateQueries();
      return { stockQty };
    },
  }),

  addDiary: defineAction({
    description: "添加一条宠物日记，可记体重、心情与食欲。",
    request: diaryInput, response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.diaryEntries).values(args).returning({ id: schema.diaryEntries.id });
      if (!row) throw new Error("添加失败，请重试");
      if (args.weightKg != null) {
        await db.update(schema.pets).set({ weightKg: args.weightKg }).where(eq(schema.pets.id, args.petId));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  updateDiary: defineAction({
    description: "修改一条宠物日记。",
    request: diaryInput.extend({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id, ...args }): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.diaryEntries).set(args).where(eq(schema.diaryEntries.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deleteDiary: defineAction({
    description: "删除一条宠物日记。",
    request: z.object({ id: z.number().int().positive() }), response: ok,
    async handler(ctx, { id }): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.diaryEntries).where(eq(schema.diaryEntries.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
