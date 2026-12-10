-- JR Scan Process — initial schema
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','editor','viewer')),
  pass_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login TEXT
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,               -- sha256 of the cookie token
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT, ua TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,              -- JSON
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  folder TEXT NOT NULL DEFAULT 'general',
  alt TEXT NOT NULL DEFAULT '',
  width INTEGER, height INTEGER,
  demo INTEGER NOT NULL DEFAULT 0,  -- 1 = demonstration asset, not real JR work
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE service_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category_id INTEGER REFERENCES service_categories(id) ON DELETE SET NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',          -- plain paragraphs separated by blank lines
  benefits TEXT NOT NULL DEFAULT '[]',    -- JSON string[]
  specs TEXT NOT NULL DEFAULT '[]',       -- JSON [{label,value}]
  options TEXT NOT NULL DEFAULT '[]',     -- JSON string[]
  materials TEXT NOT NULL DEFAULT '[]',   -- JSON string[]
  finishes TEXT NOT NULL DEFAULT '[]',    -- JSON string[]
  file_reqs TEXT NOT NULL DEFAULT '[]',   -- JSON string[]
  faqs TEXT NOT NULL DEFAULT '[]',        -- JSON [{q,a}]
  fields TEXT NOT NULL DEFAULT '[]',      -- JSON [{key,label,type,options?,required?}]
  related TEXT NOT NULL DEFAULT '[]',     -- JSON slug[]
  price_from INTEGER,                     -- PKR, null = request a quote
  hero_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  gallery TEXT NOT NULL DEFAULT '[]',     -- JSON media id[]
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 0,    -- 0 = not yet confirmed by JR
  published INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  client TEXT NOT NULL DEFAULT '',
  client_public INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT '',
  brief TEXT NOT NULL DEFAULT '',
  challenge TEXT NOT NULL DEFAULT '',
  approach TEXT NOT NULL DEFAULT '',
  production TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  cover_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  gallery TEXT NOT NULL DEFAULT '[]',
  videos TEXT NOT NULL DEFAULT '[]',      -- JSON url[] (YouTube/Vimeo links)
  services TEXT NOT NULL DEFAULT '[]',    -- JSON service slug[]
  featured INTEGER NOT NULL DEFAULT 0,
  demo INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  sort INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE faqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'General',
  published INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote TEXT NOT NULL,
  author TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 0,   -- only verified testimonials are shown publicly
  published INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT 'Guide',
  cover_media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  published INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Page content: one row per route; published + draft JSON documents
CREATE TABLE pages (
  key TEXT PRIMARY KEY,                    -- home, about, services, ...
  title TEXT NOT NULL,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  published TEXT NOT NULL DEFAULT '{}',    -- JSON {sections:[{id,type,enabled,data}]}
  draft TEXT,                              -- JSON or null
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE page_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_key TEXT NOT NULL REFERENCES pages(key) ON DELETE CASCADE,
  content TEXT NOT NULL,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  track_hash TEXT NOT NULL,                -- sha256 of private tracking code
  kind TEXT NOT NULL CHECK (kind IN ('order','quote','contact')),
  status TEXT NOT NULL DEFAULT 'New Inquiry',
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  required_date TEXT,
  message TEXT NOT NULL DEFAULT '',
  quote_amount INTEGER,
  quote_note TEXT NOT NULL DEFAULT '',
  est_delivery TEXT,
  payment_status TEXT NOT NULL DEFAULT 'Unpaid',
  customer_note TEXT NOT NULL DEFAULT '',  -- visible on tracking page
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_orders_status ON orders(status);
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  service_slug TEXT NOT NULL,
  service_title TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  width_mm REAL, height_mm REAL,
  material TEXT NOT NULL DEFAULT '',
  finish TEXT NOT NULL DEFAULT '',
  specs TEXT NOT NULL DEFAULT '{}',        -- JSON of service-specific fields
  notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE order_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  upload_token TEXT,                       -- set while upload not yet attached to an order
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE order_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,                 -- e.g. login:1.2.3.4:202612101005
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL              -- unix seconds
);

CREATE TABLE page_views (
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);
