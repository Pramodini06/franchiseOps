"""Add staff directory entries and dated records for local demonstration."""
import os
import sqlite3
import sys
from datetime import date, timedelta
from pathlib import Path

if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
    raise SystemExit("Usage: python expand_staff_examples.py PATH_TO_EXISTING_DATABASE")
os.environ["FRANCHISE_DB_PATH"] = str(Path(sys.argv[1]).resolve())
from main import hash_password
from seed_management_examples import seed

people = [
    ("01", "Ananya Desai", "b5", "Kitchen Assistant"),
    ("02", "Rohit Naik", "b5", "Service Associate"),
    ("03", "Meera Shetty", "b5", "Barista"),
    ("04", "Arjun Hegde", "b6", "Kitchen Assistant"),
    ("05", "Kavya Rao", "b6", "Service Associate"),
    ("06", "Vivek Patil", "b1", "Barista"),
    ("07", "Divya Kumar", "b2", "Kitchen Assistant"),
]
con = sqlite3.connect(os.environ["FRANCHISE_DB_PATH"])
con.execute("PRAGMA foreign_keys=ON")
count = 0
try:
    for number, name, branch, designation in people:
        if not con.execute("SELECT 1 FROM branches WHERE id=?", (branch,)).fetchone():
            continue
        cursor = con.execute("""INSERT OR IGNORE INTO users
            (id,name,email,phone,role,branchId,status,lastLogin,password_hash,employeeId,designation,joiningDate)
            VALUES(?,?,?,?,?,?,'Active','Never',?,?,?,?)""",
            ("demo-staff-" + number, name, f"staff{number}@foodops.example", f"90000000{number}",
             "Staff", branch, hash_password("demo1234"), "DEMO-" + number, designation,
             (date.today() - timedelta(days=180)).isoformat()))
        count += cursor.rowcount
    con.commit()
finally:
    con.close()
print("Staff added:", count)
print(seed(os.environ["FRANCHISE_DB_PATH"]))
