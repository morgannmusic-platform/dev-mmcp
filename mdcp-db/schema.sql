CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT,
    displayName TEXT,
    phone TEXT,
    company TEXT,
    admin INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS project_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_uid TEXT,
    title TEXT,
    description TEXT,
    type TEXT,
    budget TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_uid TEXT,
    title TEXT,
    description TEXT,
    budget REAL,
    status TEXT DEFAULT 'en_cours',
    progress INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE projects ADD COLUMN project_type TEXT DEFAULT 'landing';
ALTER TABLE projects ADD COLUMN pages_count INTEGER DEFAULT 1;
ALTER TABLE projects ADD COLUMN work_time TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN options TEXT DEFAULT '[]';
ALTER TABLE projects ADD COLUMN monthly_maintenance REAL DEFAULT 0;
ALTER TABLE projects ADD COLUMN discount TEXT DEFAULT '';

ALTER TABLE users ADD COLUMN admin INTEGER DEFAULT 0;
