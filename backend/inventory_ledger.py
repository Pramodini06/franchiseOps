"""Shared stock batches and wastage records for all inventory screens."""
from datetime import datetime, timedelta
from uuid import uuid4

from fastapi import HTTPException
from expiry import (CATEGORY_DEFAULT_SHELF_DAYS, create_synchronized_batch,
                    deduct_inventory_fefo, local_today, sync_inventory_quantity)


def historical_wastage(con, row):
    """Import a historical loss without deducting today's stock again."""
    wid = row['id']
    if con.execute('SELECT 1 FROM wastage_records WHERE id=?', (wid,)).fetchone():
        return
    item = con.execute('SELECT * FROM inventory_items WHERE id=?', (row['inventory_id'],)).fetchone()
    if not item or row['quantity'] <= 0:
        return
    bid = 'legacy-' + uuid4().hex[:12]
    when = row['created_at']; day = when[:10]
    cost = round(float(row['cost']) / float(row['quantity']), 4)
    con.execute('''INSERT INTO inventory_batches(id,inventory_id,branch_id,batch_number,ingredient_name,category,unit,
        received_date,expiry_date,initial_quantity,available_quantity,unit_cost,status,notes,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
        (bid,item['id'],item['branchId'],bid,item['name'],item['category'],item['unit'],day,day,
         row['quantity'],0,cost,'Wastage','Historical wastage',when,when))
    batch = con.execute('SELECT * FROM inventory_batches WHERE id=?', (bid,)).fetchone()
    actor = row['recorded_by']
    if actor and not con.execute('SELECT 1 FROM users WHERE id=?', (actor,)).fetchone():
        actor = None
    save_wastage_row(con, batch, row['quantity'], row['reason'], row['note'], actor, when, historical_id=wid)


def initialize_shared_ledger(con):
    """Expose the shared batches to the Module 2 reports and import old records once."""
    kind = con.execute("SELECT type FROM sqlite_master WHERE name='stock_batches'").fetchone()
    if kind and kind['type'] == 'table':
        con.execute('ALTER TABLE stock_batches RENAME TO legacy_module2_stock_batches')
    if not kind or kind['type'] == 'table':
        con.execute('''CREATE VIEW stock_batches AS SELECT b.id,b.inventory_id,b.available_quantity AS quantity,
            b.initial_quantity AS received_qty,b.unit_cost,b.expiry_date AS expires_on,b.notes AS source,
            NULL AS reference_id,b.created_at AS received_at FROM inventory_batches b WHERE b.status='Active' ''')
    if con.execute("SELECT 1 FROM app_meta WHERE key='shared_inventory_ledger_v1'").fetchone():
        return
    if kind and kind['type'] == 'table':
        legacy_lots = con.execute('''SELECT * FROM legacy_module2_stock_batches WHERE quantity>0
            AND inventory_id NOT IN (SELECT inventory_id FROM inventory_batches) ORDER BY received_at''').fetchall()
        for lot in legacy_lots:
            add_lot(con, lot['inventory_id'], lot['quantity'], lot['unit_cost'], lot['expires_on'],
                    'Imported opening stock', lot['reference_id'], lot['received_at'])
    legacy = con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='module2_wastage_records'").fetchone()
    if legacy:
        for row in con.execute('SELECT * FROM module2_wastage_records').fetchall():
            historical_wastage(con, row)
    legacy_transfers = con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='module2_stock_transfers'").fetchone()
    if legacy_transfers:
        for row in con.execute('SELECT * FROM module2_stock_transfers').fetchall():
            if con.execute('SELECT 1 FROM stock_transfers WHERE id=?', (row['id'],)).fetchone():
                continue
            actor = con.execute('SELECT id,name FROM users WHERE id=?', (row['created_by'],)).fetchone()
            item = con.execute('SELECT category FROM inventory_items WHERE id=?', (row['from_inventory_id'],)).fetchone()
            if not actor or not item:
                continue
            con.execute('''INSERT INTO stock_transfers(id,source_branch_id,destination_branch_id,source_inventory_id,
                destination_inventory_id,ingredient_name,category,unit,requested_qty,dispatched_qty,received_qty,
                status,reason,remarks,requested_by,received_by,created_at,received_at,updated_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,'Received',?,?,?,?,?,?,?)''',
                (row['id'],row['from_branch'],row['to_branch'],row['from_inventory_id'],row['to_inventory_id'],
                 row['item_name'],item['category'],row['unit'],row['quantity'],row['quantity'],row['quantity'],
                 'Imported transfer',row['note'],actor['id'],actor['id'],row['created_at'],row['created_at'],row['created_at']))
            con.execute('INSERT INTO transfer_events VALUES(?,?,?,?,?,?,?)',
                        ('evt-'+uuid4().hex[:12],row['id'],'Imported',actor['id'],actor['name'],row['note'],row['created_at']))
    con.execute("INSERT INTO app_meta VALUES('shared_inventory_ledger_v1','complete')")


def add_lot(con, inventory_id, qty, cost, expires_on, source, reference_id=None, received_at=None, user_id=None):
    item = con.execute('SELECT * FROM inventory_items WHERE id=?', (inventory_id,)).fetchone()
    if not item:
        raise HTTPException(404, 'Inventory item not found')
    today = local_today()
    expiry = expires_on or (today + timedelta(days=CATEGORY_DEFAULT_SHELF_DAYS.get(item['category'], 20))).isoformat()
    return create_synchronized_batch(
        con, inventory_id=inventory_id, branch_id=item['branchId'], supplier_id=None,
        batch_number='LOT-' + uuid4().hex[:12].upper(), ingredient_name=item['name'],
        category=item['category'], unit=item['unit'], received_date=(received_at or today.isoformat())[:10],
        expiry_date=expiry, quantity=qty, unit_cost=cost or 0, notes=source,
        reason=source, reference_id=reference_id, user_id=user_id,
        now=received_at or datetime.now().astimezone().isoformat())


def consume_lots(con, inventory_id, qty, reason, reference_id, user_id, now):
    deductions = deduct_inventory_fefo(con, inventory_id=inventory_id, needed=qty, reason=reason,
                                      reference_id=reference_id, user_id=user_id, now=now)
    result = []
    for deduction in deductions:
        lot = con.execute('SELECT expiry_date,unit_cost FROM inventory_batches WHERE id=?', (deduction['batchId'],)).fetchone()
        result.append({'quantity': deduction['deducted'], 'expires_on': lot['expiry_date'], 'unit_cost': lot['unit_cost']})
    return result


def save_wastage_row(con, batch, quantity, reason, notes, user_id, now, *, historical_id=None):
    """Store a costed wastage row. Historical seed rows do not change stock."""
    wid = historical_id or 'WST-' + uuid4().hex[:12].upper()
    cost = round(quantity * float(batch['unit_cost']), 2)
    con.execute('''INSERT INTO wastage_records(id,batch_id,inventory_id,branch_id,ingredient_name,batch_number,
        quantity,unit,unit_cost,total_cost,reason,notes,recorded_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
        (wid,batch['id'],batch['inventory_id'],batch['branch_id'],batch['ingredient_name'],batch['batch_number'],
         quantity,batch['unit'],batch['unit_cost'],cost,reason,notes,user_id,now))
    return wid, cost


def write_off(con, inventory_id, qty, reason, notes, user_id, now, batch_id=None):
    if batch_id:
        batch = con.execute('SELECT * FROM inventory_batches WHERE id=? AND inventory_id=?', (batch_id,inventory_id)).fetchone()
        if not batch or batch['status'] != 'Active' or qty > batch['available_quantity'] + 1e-9:
            raise HTTPException(409, 'This batch does not have enough stock')
        remaining = round(batch['available_quantity'] - qty, 4)
        con.execute('UPDATE inventory_batches SET available_quantity=?,status=?,updated_at=? WHERE id=?',
                    (remaining, 'Wastage' if remaining <= 0 else 'Active', now, batch_id))
        wid, cost = save_wastage_row(con, batch, qty, reason, notes, user_id, now)
        con.execute('''INSERT INTO batch_movements(id,batch_id,inventory_id,branch_id,delta,reason,reference_id,created_by,created_at)
                       VALUES(?,?,?,?,?,?,?,?,?)''', ('bm-'+uuid4().hex[:12],batch_id,inventory_id,batch['branch_id'],-qty,'Wastage: '+reason,wid,user_id,now))
        con.execute('INSERT INTO stock_movements VALUES(?,?,?,?,?,?)', (uuid4().hex,inventory_id,-qty,'Wastage: '+reason,wid,now))
        sync_inventory_quantity(con, inventory_id, now)
        return wid, cost

    deductions = deduct_inventory_fefo(con, inventory_id=inventory_id, needed=qty, reason='Wastage: '+reason,
                                      reference_id=None, user_id=user_id, now=now)
    ids, cost = [], 0
    for deduction in deductions:
        batch = con.execute('SELECT * FROM inventory_batches WHERE id=?', (deduction['batchId'],)).fetchone()
        wid, value = save_wastage_row(con, batch, deduction['deducted'], reason, notes, user_id, now)
        ids.append(wid); cost += value
    return ids[0], round(cost, 2)
