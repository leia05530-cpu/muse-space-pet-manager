DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE pets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  species TEXT NOT NULL DEFAULT '猫',
  breed TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  birth_date TEXT,
  adopt_date TEXT,
  weight_kg REAL,
  color TEXT NOT NULL DEFAULT '#0f766e',
  emoji TEXT NOT NULL DEFAULT '🐱',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE health_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT '疫苗',
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  next_date TEXT,
  interval_days INTEGER,
  place TEXT NOT NULL DEFAULT '',
  cost REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE supplies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '主粮',
  stock_qty REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'g',
  daily_use REAL,
  low_threshold REAL,
  expiry_date TEXT,
  price REAL,
  notes TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE diary_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  weight_kg REAL,
  mood TEXT NOT NULL DEFAULT '',
  appetite TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
