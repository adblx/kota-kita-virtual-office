import os
import sqlite3
from contextlib import closing
from functools import wraps
from pathlib import Path

from flask import Flask, jsonify, request, send_file, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("KOTA_KITA_DB", BASE_DIR / "users.db"))
DEV_MODE = os.getenv("KOTA_KITA_DEV_MODE", "1") == "1"
app = Flask(__name__)
app.secret_key = os.getenv("KOTA_KITA_SECRET_KEY", "local-development-key-change-before-deploy")
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)


def connect_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('admin', 'guest')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    return db


def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    with closing(connect_db()) as db, db:
        row = db.execute("SELECT id, username, role FROM users WHERE id = ?", (user_id,)).fetchone()
    return dict(row) if row else None


def admin_required(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify(error="Silakan login."), 401
        if user["role"] != "admin":
            return jsonify(error="Akses khusus Admin."), 403
        return function(*args, **kwargs)
    return wrapped


def local_dev_request():
    return DEV_MODE and request.remote_addr in ("127.0.0.1", "::1")


@app.get("/")
def home():
    return send_file(BASE_DIR / "tes.html")


@app.get("/modular")
def modular_home():
    return send_file(BASE_DIR / "index.html")


@app.get("/css/<path:filename>")
def css_files(filename):
    return send_from_directory(BASE_DIR / "css", filename)


@app.get("/js/<path:filename>")
def js_files(filename):
    return send_from_directory(BASE_DIR / "js", filename)


@app.get("/assets/<path:filename>")
def asset_files(filename):
    return send_from_directory(BASE_DIR / "assets", filename)


@app.get("/api/auth/status")
def auth_status():
    with closing(connect_db()) as db, db:
        count = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    return jsonify(authenticated=bool(current_user()), user=current_user(), user_count=count, dev_mode=local_dev_request())


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    if not 3 <= len(username) <= 32 or not username.replace("_", "").replace("-", "").isalnum():
        return jsonify(error="Username 3–32 karakter; gunakan huruf, angka, _ atau -."), 400
    if len(password) < 4:
        return jsonify(error="Password minimal 4 karakter."), 400

    try:
        with closing(connect_db()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            count = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            role = "admin" if count == 0 else "guest"
            db.execute(
                "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
                (username, generate_password_hash(password), role),
            )
    except sqlite3.IntegrityError:
        return jsonify(error="Username sudah digunakan."), 409
    session.clear()
    return jsonify(success=True, role=role, message="Akun dibuat. Silakan login ulang."), 201


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    with closing(connect_db()) as db, db:
        user = db.execute("SELECT id, username, password_hash, role FROM users WHERE username = ? COLLATE NOCASE", (username,)).fetchone()
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify(error="Username atau password salah."), 401
    session.clear()
    session["user_id"] = user["id"]
    return jsonify(success=True, user={"username": user["username"], "role": user["role"]})


@app.post("/api/auth/logout")
def logout():
    session.clear()
    return jsonify(success=True)


@app.post("/api/dev/reset-empty")
def reset_empty():
    if not local_dev_request():
        return jsonify(error="Mode pengujian hanya tersedia di server lokal."), 403
    with closing(connect_db()) as db, db:
        db.execute("DELETE FROM users")
        db.execute("DELETE FROM sqlite_sequence WHERE name = 'users'")
    session.clear()
    return jsonify(success=True)


@app.post("/api/dev/seed-demo")
def seed_demo():
    if not local_dev_request():
        return jsonify(error="Mode pengujian hanya tersedia di server lokal."), 403
    with closing(connect_db()) as db, db:
        db.execute("DELETE FROM users")
        db.execute("DELETE FROM sqlite_sequence WHERE name = 'users'")
        db.executemany(
            "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
            [
                ("kikik", generate_password_hash("1234"), "admin"),
                ("rizky", generate_password_hash("1234"), "guest"),
            ],
        )
    session.clear()
    return jsonify(success=True)


if __name__ == "__main__":
    with closing(connect_db()):
        pass
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
