"""Generate a private PostgreSQL import for one explicitly selected SQLite snapshot."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import sqlite3

COLUMNS = {
    "cars": "id make model year price image_url gallery engine horsepower zero_to_sixty top_speed transmission mileage exterior_color interior_color",
    "users": "id username email password phone profile_image",
    "wishlist": "id user_id car_id",
    "orders": "id user_id user_email car_id car_model base_price luxury_tax doc_fee total_price payment_method card_last4 cardholder_name status created_at",
}
HASH = re.compile(r"scrypt:[0-9a-f]{32}:[0-9a-f]{128}")

def pg_literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + value.replace("'", "''") + "'"

def hash_legacy_password(value):
    if not isinstance(value, str) or not value:
        raise ValueError("An account has no usable password. Repair the source before importing.")
    if HASH.fullmatch(value):
        return value
    salt = os.urandom(16)
    digest = hashlib.scrypt(value.strip().encode(), salt=salt, n=16384, r=8, p=1)
    return f"scrypt:{salt.hex()}:{digest.hex()}"

def read_snapshot(source, tables):
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db:
        rows = {}
        for table in tables:
            fields = COLUMNS[table].split()
            available = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
            if not available and table in ("wishlist", "orders"):
                rows[table] = []
                continue
            if not set(fields).issubset(available):
                raise ValueError(f"Unexpected legacy schema for {table}")
            rows[table] = list(db.execute(f"SELECT {', '.join(fields)} FROM {table} ORDER BY id"))
        return rows

def prepare_rows(rows):
    valid_cars = {row[0] for row in rows["cars"]}
    valid_users = {row[0] for row in rows.get("users", [])}
    if "users" in rows:
        rows["users"] = [(rid, name, email, hash_legacy_password(password), phone, image)
                         for rid, name, email, password, phone, image in rows["users"]]
    for _, user_id, car_id in rows.get("wishlist", []):
        if user_id not in valid_users or car_id not in valid_cars:
            raise ValueError("A wishlist entry points to a missing account or vehicle.")
    for index, order in enumerate(rows.get("orders", [])):
        rid, user_id, email, car_id, *details = order
        if details[6] != "N/A" and not re.fullmatch(r"[0-9]{4}", str(details[6])):
            details[6] = "N/A"
        rows["orders"][index] = (
            rid, user_id if user_id in valid_users else None, email,
            car_id if car_id in valid_cars else None, *details,
        )

def generate(args):
    tables = ["cars"] if args.catalog_only else list(COLUMNS)
    rows = read_snapshot(args.source, tables)
    prepare_rows(rows)
    # Lock the selected tables so the empty-target guard and the import cannot race with application writes.
    with os.fdopen(os.open(args.out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf8") as output:
        targets = ", ".join(f"hexa.{table}" for table in tables)
        print("BEGIN;\nSET LOCAL standard_conforming_strings = on;\nSET LOCAL TIME ZONE 'UTC';", file=output)
        print(f"LOCK TABLE {targets} IN SHARE ROW EXCLUSIVE MODE;", file=output)
        for table in tables:
            print(f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM hexa.{table}) THEN "
                  f"RAISE EXCEPTION 'Import requires an empty hexa.{table} table'; END IF; END $$;", file=output)
        for table in tables:
            names = ", ".join(COLUMNS[table].split())
            for row in rows[table]:
                values = ", ".join(pg_literal(value) for value in row)
                print(f"INSERT INTO hexa.{table} ({names}) VALUES ({values});", file=output)
            if rows[table]:
                maximum = rows[table][-1][0]
                # Restart is transactional, unlike setval(), and keeps the import IDs available immediately.
                print(f"ALTER TABLE hexa.{table} ALTER COLUMN id RESTART WITH {maximum + 1};", file=output)
        print("COMMIT;", file=output)
    print("Exported " + ", ".join(f"{len(rows[table])} {table}" for table in tables) + ".")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--catalog-only", action="store_true")
    try:
        generate(parser.parse_args())
    except (OSError, ValueError, sqlite3.Error) as error:
        parser.exit(1, f"Export failed: {error}\n")
