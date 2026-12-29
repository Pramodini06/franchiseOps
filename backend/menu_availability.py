from fastapi import Depends, HTTPException
from pydantic import BaseModel

class Availability(BaseModel):
    available: bool

def register(app, db, current_user, allowed_branch_ids, scope, stamp):
    con = db()
    con.executescript("""
      CREATE TABLE IF NOT EXISTS menu_branch_availability (
        item_id TEXT NOT NULL, branch_id TEXT NOT NULL, available INTEGER NOT NULL,
        PRIMARY KEY(item_id,branch_id));
      CREATE TABLE IF NOT EXISTS menu_availability_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, item_id TEXT NOT NULL, branch_id TEXT NOT NULL,
        available INTEGER NOT NULL, changed_at TEXT NOT NULL);
    """)
    con.close()

    @app.get('/api/menu-availability/history')
    def history(user=Depends(current_user)):
        ids = allowed_branch_ids(user)
        con = db()
        rows = con.execute("""SELECT e.*,m.name FROM menu_availability_events e
            JOIN menu_items m ON m.id=e.item_id ORDER BY e.id DESC LIMIT 1000""").fetchall()
        con.close()
        return [dict(r) for r in rows if r['branch_id'] in ids]

    @app.put('/api/menu-availability/{item_id}/{branch_id}')
    def update(item_id: str, branch_id: str, body: Availability, user=Depends(current_user)):
        if user['role'] not in {'Super Admin','Franchise Owner','Branch Manager'}:
            raise HTTPException(403, 'Only managers can change availability')
        scope(user, branch_id)
        con = db()
        try:
            import json
            item = con.execute('SELECT branches FROM menu_items WHERE id=?', (item_id,)).fetchone()
            if not item or branch_id not in json.loads(item['branches']):
                raise HTTPException(404, 'Menu item is not assigned to this branch')
            con.execute("""INSERT INTO menu_branch_availability VALUES(?,?,?)
                ON CONFLICT(item_id,branch_id) DO UPDATE SET available=excluded.available""",
                (item_id, branch_id, int(body.available)))
            con.execute('INSERT INTO menu_availability_events(item_id,branch_id,available,changed_at) VALUES(?,?,?,?)',
                        (item_id, branch_id, int(body.available), stamp()))
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()
        return {'available': body.available}
