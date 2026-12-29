"""Shared records for business workflows without dedicated tables."""
import json
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

DOMAINS = {
    'foodops.payroll.v1': {'Super Admin', 'Franchise Owner'},
    'foodops.staff-performance.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager'},
    'foodops.branch-management.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager'},
    'foodops.financial-management.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager'},
    'foodops.restaurant-operations.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager', 'Staff'},
    'foodops.customer-management.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager'},
    'foodops.inventory-supplier-workflows.v1': {'Super Admin', 'Franchise Owner', 'Branch Manager'},
}

class Change(BaseModel):
    key: str = Field(max_length=500)
    value: object = None
    delete: bool = False

class Changes(BaseModel):
    changes: list[Change] = Field(max_length=5000)

def register(app, db, current_user, allowed_branch_ids, scope, stamp):
    con = db()
    con.execute("""CREATE TABLE IF NOT EXISTS business_records (
        domain TEXT NOT NULL, record_key TEXT NOT NULL, branch_id TEXT,
        payload TEXT NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY(domain, record_key))""")
    con.commit()
    con.close()

    def check_domain(domain, user):
        if domain not in DOMAINS or user['role'] not in DOMAINS[domain]:
            raise HTTPException(403, 'This workflow is unavailable for your role')

    @app.get('/api/business-records/{domain}')
    def read(domain: str, user=Depends(current_user)):
        check_domain(domain, user)
        ids = allowed_branch_ids(user)
        con = db()
        rows = con.execute('SELECT record_key,branch_id,payload FROM business_records WHERE domain=?', (domain,)).fetchall()
        con.close()
        return {r['record_key']: json.loads(r['payload']) for r in rows
                if not r['branch_id'] or r['branch_id'] in ids}

    @app.post('/api/business-records/{domain}')
    def save(domain: str, body: Changes, user=Depends(current_user)):
        check_domain(domain, user)
        con = db()
        try:
            for change in body.changes:
                existing = con.execute('SELECT branch_id FROM business_records WHERE domain=? AND record_key=?',
                                       (domain, change.key)).fetchone()
                value = change.value
                branch = value.get('branchId') if isinstance(value, dict) else None
                if existing and existing['branch_id']:
                    scope(user, existing['branch_id'])
                if branch:
                    scope(user, branch)
                if change.delete:
                    con.execute('DELETE FROM business_records WHERE domain=? AND record_key=?', (domain, change.key))
                else:
                    con.execute("""INSERT INTO business_records VALUES(?,?,?,?,?)
                        ON CONFLICT(domain,record_key) DO UPDATE SET branch_id=excluded.branch_id,
                        payload=excluded.payload,updated_at=excluded.updated_at""",
                        (domain, change.key, branch, json.dumps(value, allow_nan=False), stamp()))
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()
        return {'saved': len(body.changes)}
