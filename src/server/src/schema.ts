import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const pets = sqliteTable("pets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  species: text("species").notNull().default("猫"),
  breed: text("breed").notNull().default(""),
  gender: text("gender").notNull().default(""),
  birthDate: text("birth_date"),
  adoptDate: text("adopt_date"),
  weightKg: real("weight_kg"),
  color: text("color").notNull().default("#0f766e"),
  emoji: text("emoji").notNull().default("🐱"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const healthRecords = sqliteTable("health_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  petId: integer("pet_id").notNull(),
  kind: text("kind").notNull().default("疫苗"),
  title: text("title").notNull(),
  date: text("date").notNull(),
  nextDate: text("next_date"),
  intervalDays: integer("interval_days"),
  place: text("place").notNull().default(""),
  cost: real("cost"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const supplies = sqliteTable("supplies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  petId: integer("pet_id"),
  name: text("name").notNull(),
  category: text("category").notNull().default("主粮"),
  stockQty: real("stock_qty").notNull().default(0),
  unit: text("unit").notNull().default("g"),
  dailyUse: real("daily_use"),
  lowThreshold: real("low_threshold"),
  expiryDate: text("expiry_date"),
  price: real("price"),
  notes: text("notes").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const diaryEntries = sqliteTable("diary_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  petId: integer("pet_id").notNull(),
  date: text("date").notNull(),
  weightKg: real("weight_kg"),
  mood: text("mood").notNull().default(""),
  appetite: text("appetite").notNull().default(""),
  content: text("content").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
