"""Add identifiable demonstration records to an existing FoodOps database.

Run explicitly with the database path. Existing records are never replaced.
"""
import json
import re
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path


def seed(path):
    now = datetime.now().astimezone()
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    counts = {}

    def record(domain, field, kind, item_key, value, position=0):
        key = json.dumps([field, kind, item_key], separators=(",", ":"), ensure_ascii=False)
        payload = dict(field=field, kind=kind, itemKey=item_key, value=value,
                       position=position, branchId=value.get("branchId"))
        cursor = con.execute(
            "INSERT OR IGNORE INTO business_records(domain,record_key,branch_id,payload,updated_at) VALUES(?,?,?,?,?)",
            (domain, key, payload["branchId"], json.dumps(payload, ensure_ascii=False), now.isoformat()))
        counts[domain] = counts.get(domain, 0) + cursor.rowcount

    def day(offset):
        return (now + timedelta(days=offset)).date().isoformat()

    try:
        branches = con.execute("SELECT id,name FROM branches ORDER BY CASE WHEN id IN ('b5','b6') THEN 0 ELSE 1 END,id").fetchall()
        for index, branch in enumerate(branches):
            bid = branch["id"]
            audit_id = "demo-audit-" + bid
            record("foodops.branch-management.v1", "audits", "array", audit_id, {
                "id": audit_id, "branchId": bid, "category": ["Cleanliness", "Inventory", "Food Quality"][index % 3],
                "scheduledDate": day(-3 - index), "auditor": "Demo auditor",
                "result": ["Passed", "Needs Improvement", "Pending"][index % 3],
                "remarks": "Sample audit for demonstration.",
                "actions": [{"title": "Review stock rotation (demo)", "assignedTo": "Branch manager",
                             "dueDate": day(5), "status": "Open"}] if index % 3 == 1 else []
            }, index)
            agreement_id = "demo-agreement-" + bid
            record("foodops.branch-management.v1", "agreements", "array", agreement_id, {
                "id": agreement_id, "branchId": bid, "startDate": day(-365),
                "expiryDate": day(20 if index % 3 == 0 else 365),
                "renewalDate": day(15 if index % 3 == 0 else 335),
                "status": "Active", "terms": "Sample agreement for demonstration only."
            }, index)

        staff = con.execute("SELECT id,name,branchId,employeeId FROM users WHERE role='Staff' AND status='Active'").fetchall()
        for index, employee in enumerate(staff):
            eid, bid = employee["id"], employee["branchId"]
            leave_id = f"demo-leave-{eid}"
            cursor = con.execute("""INSERT OR IGNORE INTO leave_requests
                (id,employee_id,branchId,leave_type,start_date,end_date,reason,status,created_at)
                VALUES(?,?,?,?,?,?,?,'Pending',?)""",
                (leave_id, eid, bid, "Personal leave", day(7 + index), day(7 + index),
                 "Sample leave request for demonstration.", now.isoformat()))
            counts["leaves"] = counts.get("leaves", 0) + cursor.rowcount
            for offset in range(14):
                date = (now - timedelta(days=offset)).date()
                if date.weekday() >= 5:
                    continue
                status = "Late" if offset == 2 else "Present"
                rid = f"demo-attendance-{eid}-{date.isoformat()}"
                cursor = con.execute("""INSERT OR IGNORE INTO attendance_records
                    (id,employee_id,branchId,attendance_date,status,check_in,check_out,updated_at,working_minutes)
                    VALUES(?,?,?,?,?,?,?,?,?)""",
                    (rid, eid, bid, date.isoformat(), status, "09:15" if status == "Late" else "09:00",
                     "17:00", now.isoformat(), 465 if status == "Late" else 480))
                counts["attendance"] = counts.get("attendance", 0) + cursor.rowcount
                if cursor.rowcount:
                    con.execute("""INSERT INTO attendance_history
                        (id,attendance_id,employee_id,branchId,attendance_date,new_status,new_check_in,new_check_out,working_minutes,changed_at)
                        VALUES(?,?,?,?,?,?,?,?,?,?)""",
                        (rid, rid, eid, bid, date.isoformat(), status, "09:15" if status == "Late" else "09:00",
                         "17:00", 465 if status == "Late" else 480, now.isoformat()))
            month = now.strftime("%Y-%m")
            item_key = f"{month}:{eid}"
            record("foodops.payroll.v1", "records", "map", item_key, {
                "employeeId": eid, "employeeName": employee["name"], "employeeCode": employee["employeeId"] or "",
                "branchId": bid, "month": month, "basicSalary": 22000 + index * 2000,
                "allowances": 1500, "deductions": 500, "status": "Pending", "isSample": True
            })

        for index, branch in enumerate(branches[:2]):
            bid = branch["id"]
            customers = con.execute("""SELECT DISTINCT customer FROM orders WHERE branchId=?
                AND is_sample=1 AND customer!='' ORDER BY customer LIMIT 3""", (bid,)).fetchall()
            for j, customer in enumerate(customers):
                name = customer["customer"].strip()
                key = re.sub(r"\s+", " ", name.lower())
                mid = f"demo-membership-{bid}-{j}"
                record("foodops.customer-management.v1", "memberships", "array", mid, {
                    "id": mid, "branchId": bid, "customerKey": key, "customer": name,
                    "planId": ["silver", "gold", "basic"][j], "planName": ["Silver", "Gold", "Basic"][j],
                    "status": "Active", "startedAt": (now - timedelta(days=60)).isoformat(),
                    "expiresAt": (now + timedelta(days=[12, 180, -5][j])).isoformat(), "isSample": True
                }, j)

        for index, branch in enumerate(branches[:2]):
            bid = branch["id"]
            template = con.execute("""SELECT id,customer,phone,type,payment,subtotal,tax,total
                FROM orders WHERE branchId=? AND is_sample=1 AND status='Completed' LIMIT 1""", (bid,)).fetchone()
            if not template:
                continue
            for j in range(3):
                oid = f"DEMO-PREP-{bid}-{j}"
                ready = now - timedelta(minutes=10 + j * 20)
                started = ready - timedelta(minutes=12 + j * 4)
                cursor = con.execute("""INSERT OR IGNORE INTO orders
                    (id,customer,phone,branchId,type,payment,status,subtotal,tax,total,date,is_sample,prep_started_at,prep_ready_at)
                    VALUES(?,?,?,?,?,?,'Completed',?,?,?,?,1,?,?)""",
                    (oid, template["customer"], template["phone"], bid, template["type"], template["payment"],
                     template["subtotal"], template["tax"], template["total"], started.isoformat(),
                     started.isoformat(), ready.isoformat()))
                if cursor.rowcount:
                    con.execute("""INSERT INTO order_items(order_id,itemId,name,price,qty)
                        SELECT ?,itemId,name,price,qty FROM order_items WHERE order_id=?""", (oid, template["id"]))
                    counts["preparation"] = counts.get("preparation", 0) + 1
        con.commit()
        return counts
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        raise SystemExit("Usage: python seed_management_examples.py PATH_TO_EXISTING_DATABASE")
    print(seed(Path(sys.argv[1])))
