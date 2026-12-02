-- 001_init.sql：建齐第 3 章所有表与索引（design.md）
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('admin','editor')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX ix_sessions_exp ON admin_sessions(expires_at);

CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  username TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  entity_id INTEGER NULL,
  detail_json TEXT NOT NULL DEFAULT '{}',
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX ix_audit_created ON audit_logs(created_at);

CREATE TABLE teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  bio_json TEXT NOT NULL DEFAULT '[]',
  experience_json TEXT NOT NULL DEFAULT '[]',
  photo_url TEXT NOT NULL,
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK(is_featured IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX ux_teachers_slug ON teachers(slug) WHERE deleted_at IS NULL;
CREATE INDEX ix_teachers_pub ON teachers(is_published, deleted_at, sort_order);

CREATE TABLE news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body_json TEXT NOT NULL DEFAULT '[]',
  gallery_json TEXT NOT NULL DEFAULT '[]',
  publish_date TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0 CHECK(is_pinned IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX ux_news_slug ON news(slug) WHERE deleted_at IS NULL;
CREATE INDEX ix_news_pub ON news(is_published, deleted_at, is_pinned, publish_date);

CREATE TABLE videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  intro TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL,
  file_url TEXT,
  duration_sec INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE INDEX ix_videos_pub ON videos(is_published, deleted_at, sort_order);

CREATE TABLE courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  facts_json TEXT NOT NULL DEFAULT '[]',
  outline_json TEXT NOT NULL DEFAULT '[]',
  outcomes_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX ux_courses_slug ON courses(slug) WHERE deleted_at IS NULL;
CREATE INDEX ix_courses_pub ON courses(is_published, deleted_at, sort_order);

CREATE TABLE course_teachers (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY(course_id, teacher_id)
);

CREATE TABLE course_videos (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY(course_id, video_id)
);

CREATE TABLE cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  case_no TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  problem TEXT NOT NULL DEFAULT '',
  people TEXT NOT NULL DEFAULT '',
  highlight TEXT NOT NULL DEFAULT '',
  evaluation TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  steps_json TEXT NOT NULL DEFAULT '[]',
  deliverables_json TEXT NOT NULL DEFAULT '[]',
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK(is_featured IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX ux_cases_slug ON cases(slug) WHERE deleted_at IS NULL;
CREATE INDEX ix_cases_pub ON cases(is_published, deleted_at, sort_order);

CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('image','video')),
  storage TEXT NOT NULL CHECK(storage IN ('upload','static')),
  url TEXT NOT NULL UNIQUE,
  rel_path TEXT,
  original_name TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  alt TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE INDEX ix_media_kind ON media(kind, deleted_at, created_at);
