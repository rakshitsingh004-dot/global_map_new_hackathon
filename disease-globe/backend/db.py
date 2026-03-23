import sqlite3

DB_FILE = "disease.db"

def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('DROP TABLE IF EXISTS hotspots')
    c.execute('''
        CREATE TABLE hotspots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            country TEXT,
            disease TEXT,
            lat REAL,
            lng REAL,
            cases INTEGER,
            deaths INTEGER,
            recovered INTEGER,
            active INTEGER,
            updated INTEGER,
            severity TEXT,
            UNIQUE(country, disease)
        )
    ''')
    conn.commit()
    conn.close()

def save_hotspots(hotspots):
    conn = get_db_connection()
    c = conn.cursor()
    # Bulk insert/replace
    for h in hotspots:
        c.execute('''
            INSERT INTO hotspots (country, disease, lat, lng, cases, deaths, recovered, active, updated, severity)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(country, disease) DO UPDATE SET
                cases=excluded.cases,
                deaths=excluded.deaths,
                recovered=excluded.recovered,
                active=excluded.active,
                updated=excluded.updated,
                severity=excluded.severity
        ''', (
            h['country'], h['disease'], h['lat'], h['lng'], h['cases'], h['deaths'],
            h['recovered'], h['active'], h['updated'], h['severity']
        ))
    conn.commit()
    conn.close()

def get_hotspots():
    conn = get_db_connection()
    c = conn.cursor()
    c.execute('SELECT * FROM hotspots')
    rows = c.fetchall()
    conn.close()
    return [dict(row) for row in rows]
