from __future__ import annotations
import json, os, secrets, sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4
from fastapi import FastAPI, Depends, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from hashlib import pbkdf2_hmac

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv('FRANCHISE_DB_PATH', ROOT / 'franchiseops.db'))
app = FastAPI(title='FranchiseOps API', version='1.0.0')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173','http://127.0.0.1:5173'], allow_methods=['*'], allow_headers=['*'])

def db():
    con=sqlite3.connect(DB_PATH); con.row_factory=sqlite3.Row; con.execute('PRAGMA foreign_keys=ON'); return con

def stamp(): return datetime.now(timezone.utc).isoformat()
def hash_password(pw, salt=None):
    salt=salt or secrets.token_bytes(16); return salt.hex()+':'+pbkdf2_hmac('sha256',pw.encode(),salt,180000).hex()
def check_password(pw, encoded):
    try:
        salt,expected=encoded.split(':'); return secrets.compare_digest(pbkdf2_hmac('sha256',pw.encode(),bytes.fromhex(salt),180000).hex(),expected)
    except Exception: return False

def init_db():
    con=db()
    con.executescript('''
    CREATE TABLE IF NOT EXISTS branches(id TEXT PRIMARY KEY,name TEXT NOT NULL,short TEXT,code TEXT NOT NULL UNIQUE,city TEXT NOT NULL,address TEXT NOT NULL,phone TEXT NOT NULL,manager TEXT NOT NULL,status TEXT NOT NULL,revenue REAL NOT NULL DEFAULT 0,orders INTEGER NOT NULL DEFAULT 0,rating REAL NOT NULL DEFAULT 0,opened TEXT NOT NULL,franchiseOwnerId TEXT);
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,phone TEXT NOT NULL,role TEXT NOT NULL,branchId TEXT NOT NULL DEFAULT 'all',status TEXT NOT NULL,lastLogin TEXT NOT NULL DEFAULT 'Never',password_hash TEXT NOT NULL,employeeId TEXT,designation TEXT NOT NULL DEFAULT '',joiningDate TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS menu_items(id TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,price REAL NOT NULL,emoji TEXT,description TEXT,veg INTEGER NOT NULL,sold INTEGER NOT NULL DEFAULT 0,branches TEXT NOT NULL,available INTEGER NOT NULL DEFAULT 1,image TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,customer TEXT NOT NULL,phone TEXT NOT NULL,branchId TEXT NOT NULL,type TEXT NOT NULL,payment TEXT NOT NULL,status TEXT NOT NULL,subtotal REAL NOT NULL,tax REAL NOT NULL,total REAL NOT NULL,date TEXT NOT NULL,is_sample INTEGER NOT NULL DEFAULT 0,FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL,itemId TEXT NOT NULL,name TEXT NOT NULL,price REAL NOT NULL,qty INTEGER NOT NULL,FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires_at TEXT NOT NULL,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
<<<<<<< HEAD
=======
    CREATE TABLE IF NOT EXISTS inventory_items(id TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,quantity REAL NOT NULL DEFAULT 0,unit TEXT NOT NULL,minimum REAL NOT NULL DEFAULT 0,branchId TEXT NOT NULL,updated_at TEXT NOT NULL,FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS stock_movements(id TEXT PRIMARY KEY,inventory_id TEXT NOT NULL,delta REAL NOT NULL,reason TEXT NOT NULL,reference_id TEXT,created_at TEXT NOT NULL,FOREIGN KEY(inventory_id) REFERENCES inventory_items(id));
    CREATE TABLE IF NOT EXISTS recipes(id TEXT PRIMARY KEY,menu_item_id TEXT NOT NULL,ingredient_name TEXT NOT NULL,quantity_per_serving REAL NOT NULL,unit TEXT NOT NULL,FOREIGN KEY(menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,UNIQUE(menu_item_id,ingredient_name,unit));
    CREATE TABLE IF NOT EXISTS branch_recipes(id TEXT PRIMARY KEY,menu_item_id TEXT NOT NULL,branchId TEXT NOT NULL,ingredient_name TEXT NOT NULL,quantity_per_serving REAL NOT NULL,unit TEXT NOT NULL,FOREIGN KEY(menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,FOREIGN KEY(branchId) REFERENCES branches(id),UNIQUE(menu_item_id,branchId,ingredient_name,unit));
    CREATE TABLE IF NOT EXISTS suppliers(id TEXT PRIMARY KEY,name TEXT NOT NULL,contact TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL,branchId TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Active',FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS purchases(id TEXT PRIMARY KEY,supplier_id TEXT NOT NULL,branchId TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Draft',created_at TEXT NOT NULL,received_at TEXT,FOREIGN KEY(supplier_id) REFERENCES suppliers(id),FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS purchase_items(id TEXT PRIMARY KEY,purchase_id TEXT NOT NULL,inventory_id TEXT NOT NULL,quantity REAL NOT NULL,unit_cost REAL NOT NULL,FOREIGN KEY(purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,FOREIGN KEY(inventory_id) REFERENCES inventory_items(id));
    CREATE TABLE IF NOT EXISTS expenses(id TEXT PRIMARY KEY,branchId TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,amount REAL NOT NULL,spent_on TEXT NOT NULL,created_by TEXT NOT NULL,FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS customer_feedback(id TEXT PRIMARY KEY,branchId TEXT NOT NULL,customer TEXT NOT NULL,rating INTEGER NOT NULL,comment TEXT NOT NULL,created_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'New',FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS attendance_records(id TEXT PRIMARY KEY,employee_id TEXT NOT NULL,branchId TEXT NOT NULL,attendance_date TEXT NOT NULL,status TEXT NOT NULL,check_in TEXT NOT NULL DEFAULT '',check_out TEXT NOT NULL DEFAULT '',updated_by TEXT,updated_at TEXT NOT NULL,working_minutes INTEGER NOT NULL DEFAULT 0,UNIQUE(employee_id,attendance_date),FOREIGN KEY(employee_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(branchId) REFERENCES branches(id),FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS shifts(id TEXT PRIMARY KEY,branchId TEXT NOT NULL,name TEXT NOT NULL,start_time TEXT NOT NULL,end_time TEXT NOT NULL,break_minutes INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,UNIQUE(branchId,name),FOREIGN KEY(branchId) REFERENCES branches(id));
    CREATE TABLE IF NOT EXISTS employee_shifts(employee_id TEXT PRIMARY KEY,shift_id TEXT NOT NULL,assigned_at TEXT NOT NULL,FOREIGN KEY(employee_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(shift_id) REFERENCES shifts(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS leave_requests(id TEXT PRIMARY KEY,employee_id TEXT NOT NULL,branchId TEXT NOT NULL,leave_type TEXT NOT NULL,start_date TEXT NOT NULL,end_date TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Pending',reviewed_by TEXT,reviewed_at TEXT,created_at TEXT NOT NULL,FOREIGN KEY(employee_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(branchId) REFERENCES branches(id),FOREIGN KEY(reviewed_by) REFERENCES users(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS attendance_history(id TEXT PRIMARY KEY,attendance_id TEXT NOT NULL,employee_id TEXT NOT NULL,branchId TEXT NOT NULL,attendance_date TEXT NOT NULL,old_status TEXT,new_status TEXT NOT NULL,old_check_in TEXT,new_check_in TEXT NOT NULL,old_check_out TEXT,new_check_out TEXT NOT NULL,working_minutes INTEGER NOT NULL,changed_by TEXT,changed_at TEXT NOT NULL,FOREIGN KEY(employee_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(branchId) REFERENCES branches(id),FOREIGN KEY(changed_by) REFERENCES users(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS alert_states(user_id TEXT NOT NULL,alert_id TEXT NOT NULL,is_read INTEGER NOT NULL DEFAULT 0,is_dismissed INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,alert_id),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
>>>>>>> 6ec5001 (Updated project files)
    ''')
    user_columns={row['name'] for row in con.execute('PRAGMA table_info(users)').fetchall()}
    if 'employeeId' not in user_columns: con.execute('ALTER TABLE users ADD COLUMN employeeId TEXT')
    if 'designation' not in user_columns: con.execute("ALTER TABLE users ADD COLUMN designation TEXT NOT NULL DEFAULT ''")
    if 'joiningDate' not in user_columns: con.execute("ALTER TABLE users ADD COLUMN joiningDate TEXT NOT NULL DEFAULT ''")
    branch_columns={row['name'] for row in con.execute('PRAGMA table_info(branches)').fetchall()}
    migrate_branch_owners='franchiseOwnerId' not in branch_columns
    if migrate_branch_owners: con.execute('ALTER TABLE branches ADD COLUMN franchiseOwnerId TEXT')
    attendance_columns={row['name'] for row in con.execute('PRAGMA table_info(attendance_records)').fetchall()}
    if 'working_minutes' not in attendance_columns: con.execute('ALTER TABLE attendance_records ADD COLUMN working_minutes INTEGER NOT NULL DEFAULT 0')
    expense_columns={row['name'] for row in con.execute('PRAGMA table_info(expenses)').fetchall()}
    if 'name' not in expense_columns: con.execute("ALTER TABLE expenses ADD COLUMN name TEXT NOT NULL DEFAULT ''")
    if 'payment_method' not in expense_columns: con.execute("ALTER TABLE expenses ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'Unspecified'")
    order_columns={row['name'] for row in con.execute('PRAGMA table_info(orders)').fetchall()}
    if 'is_sample' not in order_columns:
        con.execute('ALTER TABLE orders ADD COLUMN is_sample INTEGER NOT NULL DEFAULT 0')
        from seed_data import ORDERS as SAMPLE_ORDERS
        for sample in SAMPLE_ORDERS:
            subtotal=sum(line['price']*line['qty'] for line in sample['lines'])
            tax=round(subtotal*.05,2)
            saved=con.execute('SELECT customer,branchId,subtotal,tax,total FROM orders WHERE id=?',(sample['id'],)).fetchone()
            if not saved or (saved['customer'],saved['branchId'],round(saved['subtotal'],2),round(saved['tax'],2),round(saved['total'],2))!=(sample['customer'],sample['branchId'],round(subtotal,2),round(tax,2),round(subtotal+tax,2)):
                continue
            saved_lines=con.execute('SELECT itemId,name,price,qty FROM order_items WHERE order_id=?',(sample['id'],)).fetchall()
            expected_lines=sorted((line['itemId'],line['name'],line['price'],line['qty']) for line in sample['lines'])
            actual_lines=sorted((line['itemId'],line['name'],line['price'],line['qty']) for line in saved_lines)
            if actual_lines==expected_lines: con.execute('UPDATE orders SET is_sample=1 WHERE id=?',(sample['id'],))
    con.execute('CREATE UNIQUE INDEX IF NOT EXISTS users_employee_id_unique ON users(employeeId) WHERE employeeId IS NOT NULL AND employeeId!=""')
    con.execute("UPDATE attendance_records SET status='On Leave' WHERE status='On leave'")
    seed_default_branches=con.execute('SELECT COUNT(*) FROM branches').fetchone()[0]==0
    if seed_default_branches:
        from seed_data import BRANCHES, MENU, USERS
        con.executemany('INSERT INTO branches(id,name,short,code,city,address,phone,manager,status,revenue,orders,rating,opened) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[(b['id'],b['name'],b.get('short'),b['code'],b['city'],b['address'],b['phone'],b['manager'],b['status'],b['revenue'],b['orders'],b['rating'],b['opened']) for b in BRANCHES])
        for u in USERS:
            con.execute('INSERT INTO users(id,name,email,phone,role,branchId,status,lastLogin,password_hash) VALUES(?,?,?,?,?,?,?,?,?)',(u['id'],u['name'],u['email'],u['phone'],u['role'],u['branchId'],u['status'],u['lastLogin'],hash_password('demo1234')))
        con.executemany('INSERT INTO menu_items VALUES(?,?,?,?,?,?,?,?,?,?,?)',[(m['id'],m['name'],m['category'],m['price'],m['emoji'],m['description'],int(m['veg']),m['sold'],json.dumps(m['branches']),int(m['available']),m.get('image','')) for m in MENU])
        from seed_data import ORDERS
        for o in ORDERS:
            lines=o['lines']; subtotal=sum(x['price']*x['qty'] for x in lines); tax=round(subtotal*.05,2); oid=o['id']
            con.execute('INSERT INTO orders(id,customer,phone,branchId,type,payment,status,subtotal,tax,total,date,is_sample) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)',(oid,o['customer'],o['phone'],o['branchId'],o['type'],o['payment'],o['status'],subtotal,tax,subtotal+tax,o['date']))
            con.executemany('INSERT INTO order_items(order_id,itemId,name,price,qty) VALUES(?,?,?,?,?)',[(oid,x['itemId'],x['name'],x['price'],x['qty']) for x in lines])
    if migrate_branch_owners or seed_default_branches:
        con.execute("UPDATE branches SET franchiseOwnerId='u2' WHERE id IN ('b1','b2','b3','b4') AND franchiseOwnerId IS NULL")
        con.commit()
    con.close()
init_db()

ROLE_KEYS={'Super Admin':'super_admin','Franchise Owner':'franchise_owner','Branch Manager':'branch_manager','Staff':'staff'}
ROLE_LABELS={v:k for k,v in ROLE_KEYS.items()}
class LoginIn(BaseModel): email:str; password:str
<<<<<<< HEAD
class BranchIn(BaseModel): name:str; short:str|None=None; code:str; city:str; address:str; phone:str; manager:str; status:str='Active'; revenue:float=0; orders:int=0; rating:float=0; opened:str|None=None
class MenuIn(BaseModel): name:str; category:str; price:float=Field(ge=0); emoji:str='🍽️'; description:str=''; veg:bool=True; sold:int=0; branches:list[str]; available:bool=True; image:str=''
class UserIn(BaseModel): name:str; email:str; phone:str; role:str; branchId:str='all'; status:str='Active'; password:str='demo1234'
class OrderLine(BaseModel): itemId:str; name:str; price:float=Field(ge=0); qty:int=Field(gt=0)
class OrderIn(BaseModel): customer:str; phone:str; branchId:str; type:str; payment:str; lines:list[OrderLine]
class StatusIn(BaseModel): status:str
class QuestionIn(BaseModel): question:str=Field(min_length=2,max_length=500)
=======
class ProfileIn(BaseModel): name:str=Field(min_length=2,max_length=120); email:str=Field(pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$'); phone:str=Field(min_length=7,max_length=20)
class BranchIn(BaseModel): name:str=Field(min_length=2,max_length=120); short:str|None=Field(default=None,max_length=80); code:str=Field(min_length=2,max_length=32); city:str=Field(min_length=2,max_length=80); address:str=Field(min_length=5,max_length=240); phone:str=Field(min_length=7,max_length=20); manager:str=Field(min_length=2,max_length=120); status:Literal['Active','Maintenance','Inactive']='Active'; revenue:float=Field(default=0,ge=0); orders:int=Field(default=0,ge=0); rating:float=Field(default=0,ge=0,le=5); opened:str|None=None; franchiseOwnerId:str|None=None
class MenuIn(BaseModel): name:str=Field(min_length=2,max_length=120); category:str=Field(min_length=2,max_length=80); price:float=Field(ge=0,le=100000); emoji:str='🍽️'; description:str=Field(default='',max_length=500); veg:bool=True; sold:int=Field(default=0,ge=0); branches:list[str]; available:bool=True; image:str=Field(default='',max_length=2000)
class UserIn(BaseModel): name:str=Field(min_length=2,max_length=120); email:str=Field(pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$'); phone:str=Field(min_length=7,max_length=20); role:Literal['Super Admin','Franchise Owner','Branch Manager','Staff']; branchId:str='all'; status:Literal['Active','On leave','Inactive']='Active'; password:str=Field(default='demo1234',min_length=8,max_length=128); employeeId:str=''; designation:str=''; joiningDate:str=''
class OrderLine(BaseModel): itemId:str; name:str=Field(min_length=1,max_length=120); price:float=Field(ge=0); qty:int=Field(gt=0,le=100)
class OrderIn(BaseModel): customer:str=Field(min_length=2,max_length=120); phone:str=Field(min_length=7,max_length=20); branchId:str; type:Literal['Dine-in','Takeaway','Delivery']; payment:Literal['Cash','Card','UPI']; lines:list[OrderLine]
class StatusIn(BaseModel): status:str=Field(min_length=2,max_length=20)
class QuestionIn(BaseModel): question:str=Field(min_length=2,max_length=500)
class InventoryIn(BaseModel): name:str=Field(min_length=2,max_length=120); category:str=Field(min_length=2,max_length=80); quantity:float=Field(ge=0); unit:str=Field(min_length=1,max_length=20); minimum:float=Field(ge=0); branchId:str
class RecipeLineIn(BaseModel): ingredientName:str=Field(min_length=2,max_length=120); quantityPerServing:float=Field(gt=0); unit:str=Field(min_length=1,max_length=20)
class RecipeIn(BaseModel): menuItemId:str; ingredients:list[RecipeLineIn]
class SupplierIn(BaseModel): name:str=Field(min_length=2,max_length=120); contact:str=Field(min_length=2,max_length=120); phone:str=Field(min_length=7,max_length=20); email:str=''; branchId:str; status:Literal['Active','Inactive']='Active'
class PurchaseLineIn(BaseModel): inventoryId:str; quantity:float=Field(gt=0); unitCost:float=Field(ge=0)
class PurchaseIn(BaseModel): supplierId:str; branchId:str; lines:list[PurchaseLineIn]
class ExpenseIn(BaseModel): branchId:str; name:str=Field(default='',max_length=120); category:str=Field(min_length=2,max_length=80); description:str=Field(min_length=2,max_length=240); amount:float=Field(gt=0); spentOn:str; paymentMethod:Literal['Cash','UPI','Bank Transfer','Card','Unspecified']='Unspecified'
class FeedbackIn(BaseModel): branchId:str; customer:str=Field(min_length=2,max_length=120); rating:int=Field(ge=1,le=5); comment:str=Field(min_length=2,max_length=1000)
class StaffIn(BaseModel):
    employeeId:str=Field(min_length=2,max_length=32,pattern=r'^[A-Za-z0-9][A-Za-z0-9-]*$')
    name:str=Field(min_length=2,max_length=120)
    email:str=Field(pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    phone:str=Field(min_length=7,max_length=20,pattern=r'^\+?[0-9][0-9 -]{5,18}[0-9]$')
    designation:str=Field(min_length=2,max_length=80)
    joiningDate:str
    branchId:str
    status:Literal['Active','Inactive']='Active'
    password:str=Field(default='',max_length=128)
class ShiftIn(BaseModel):
    branchId:str
    name:str=Field(min_length=2,max_length=80)
    start:str
    end:str
    breakMinutes:int=Field(default=0,ge=0,le=480)
class ShiftAssignmentIn(BaseModel): shiftId:str|None=None
class AttendanceIn(BaseModel): employeeId:str; date:str; status:Literal['Present','Absent','Late','Half-day','On Leave','On leave']; checkIn:str=''; checkOut:str=''
class LeaveIn(BaseModel):
    leaveType:Literal['Annual leave','Sick leave','Personal leave','Unpaid leave','Other']
    startDate:str
    endDate:str
    reason:str=Field(min_length=3,max_length=1000)
class LeaveDecisionIn(BaseModel): status:Literal['Approved','Rejected']
class AlertStateIn(BaseModel): readIds:list[str]=Field(default_factory=list); dismissedIds:list[str]=Field(default_factory=list)
>>>>>>> 6ec5001 (Updated project files)

def user_dict(row):
    d=dict(row); d.pop('password_hash',None); return d
def current_user(authorization:str|None=Header(default=None)):
    if not authorization or not authorization.startswith('Bearer '): raise HTTPException(401,'Sign in to continue')
    con=db(); row=con.execute('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?',(authorization[7:],stamp())).fetchone(); con.close()
    if not row: raise HTTPException(401,'Session expired; sign in again')
    return user_dict(row)
def scope(user, branch_id):
    if user['role']=='Super Admin': return
    if user['role']=='Franchise Owner' and branch_id in allowed_branch_ids(user): return
    if user.get('branchId')==branch_id: return
    raise HTTPException(403,'You do not have access to this branch')
<<<<<<< HEAD
=======
def allowed_branch_ids(user):
    if user['role']=='Super Admin': return {r['id'] for r in rows('SELECT id FROM branches')}
    if user['role']=='Franchise Owner': return {r['id'] for r in rows('SELECT id FROM branches WHERE franchiseOwnerId=?',(user['id'],))}
    return {user.get('branchId')}
def validate_user_assignment(user, role, branch_id):
    allowed_roles={'Super Admin','Franchise Owner','Branch Manager','Staff'}
    if role not in allowed_roles: raise HTTPException(422,'Invalid user role')
    if user['role']=='Franchise Owner' and role not in {'Branch Manager','Staff'}:
        raise HTTPException(403,'Franchise owners can only manage branch managers and staff')
    if role in {'Super Admin','Franchise Owner'}:
        if user['role']!='Super Admin' or branch_id!='all': raise HTTPException(403,'Only a super admin can assign platform-wide roles')
    elif branch_id not in allowed_branch_ids(user):
        raise HTTPException(403,'You cannot assign a user outside your branch scope')
    if branch_id!='all' and not rows('SELECT id FROM branches WHERE id=?',(branch_id,)):
        raise HTTPException(422,'Branch does not exist')
def validate_employee_fields(data):
    if data['role'] not in {'Branch Manager','Staff'}: return
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9-]{1,31}',data['employeeId'].strip()):
        raise HTTPException(422,'Enter a valid employee ID')
    if len(data['designation'].strip())<2: raise HTTPException(422,'Enter a designation')
    try: datetime.strptime(data['joiningDate'],'%Y-%m-%d')
    except ValueError: raise HTTPException(422,'Joining date must use YYYY-MM-DD format')
    if data['status']=='On leave': raise HTTPException(422,'Employee status must be Active or Inactive')
>>>>>>> 6ec5001 (Updated project files)
def require(user, roles):
    if user['role'] not in roles: raise HTTPException(403,'Your role cannot perform this action')
def rows(sql,args=(),convert=None):
    con=db(); result=[dict(r) for r in con.execute(sql,args).fetchall()]; con.close()
    if convert: result=[convert(r) for r in result]
    return result
def clean_menu(r): r['branches']=json.loads(r['branches']); r['veg']=bool(r['veg']); r['available']=bool(r['available']); return r

@app.get('/api/health')
def health(): return {'status':'ok','database':'sqlite','timestamp':stamp()}
@app.post('/api/auth/login')
def login(body:LoginIn):
    con=db(); row=con.execute('SELECT * FROM users WHERE lower(email)=lower(?)',(body.email,)).fetchone()
    if not row or row['status']!='Active' or not check_password(body.password,row['password_hash']): con.close(); raise HTTPException(401,'Email or password is incorrect')
    token=secrets.token_urlsafe(36); expires=(datetime.now(timezone.utc)+timedelta(hours=12)).isoformat(); con.execute('INSERT INTO sessions VALUES(?,?,?)',(token,row['id'],expires)); con.execute('UPDATE users SET lastLogin=? WHERE id=?',(datetime.now().astimezone().strftime('Today, %H:%M'),row['id'])); con.commit(); result=user_dict(con.execute('SELECT * FROM users WHERE id=?',(row['id'],)).fetchone()); con.close()
    return {'token':token,'user':result,'roleKey':ROLE_KEYS.get(result['role'])}
@app.get('/api/auth/me')
def me(user=Depends(current_user)): return {'user':user,'roleKey':ROLE_KEYS.get(user['role'])}
@app.post('/api/auth/logout')
def logout(authorization:str|None=Header(default=None)):
    if authorization and authorization.startswith('Bearer '):
        con=db(); con.execute('DELETE FROM sessions WHERE token=?',(authorization[7:],)); con.commit(); con.close()
    return {'ok':True}
@app.get('/api/branches')
def get_branches(user=Depends(current_user)):
    if user['role']=='Super Admin': return rows('SELECT * FROM branches ORDER BY name')
    if user['role']=='Franchise Owner': return rows('SELECT * FROM branches WHERE franchiseOwnerId=? ORDER BY name',(user['id'],))
    return rows('SELECT * FROM branches WHERE id=?',(user['branchId'],))
@app.post('/api/branches')
def add_branch(body:BranchIn,user=Depends(current_user)):
<<<<<<< HEAD
    require(user,['Super Admin','Franchise Owner']); d=body.model_dump(); d['id']='b'+uuid4().hex[:8]; d['short']=d['short'] or d['city']; d['opened']=d['opened'] or stamp()[:10]
=======
    require(user,['Super Admin','Franchise Owner']); d=model_data(body); d['id']='b'+uuid4().hex[:8]; d['short']=d['short'] or d['city']; d['opened']=d['opened'] or stamp()[:10]
    owner_id=user['id'] if user['role']=='Franchise Owner' else d.get('franchiseOwnerId')
>>>>>>> 6ec5001 (Updated project files)
    con=db()
    if owner_id and not con.execute("SELECT id FROM users WHERE id=? AND role='Franchise Owner' AND status='Active'",(owner_id,)).fetchone():
        con.close(); raise HTTPException(422,'Select an active franchise owner')
    try: con.execute('INSERT INTO branches(id,name,short,code,city,address,phone,manager,status,revenue,orders,rating,opened,franchiseOwnerId) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',tuple(d[k] for k in ['id','name','short','code','city','address','phone','manager','status','revenue','orders','rating','opened'])+(owner_id,)); con.commit()
    except sqlite3.IntegrityError: con.close(); raise HTTPException(409,'Branch code already exists')
    con.close(); return d
@app.put('/api/branches/{item_id}')
def update_branch(item_id:str,body:BranchIn,user=Depends(current_user)):
<<<<<<< HEAD
    require(user,['Super Admin','Franchise Owner']); d=body.model_dump(); con=db(); cur=con.execute('UPDATE branches SET name=?,short=?,code=?,city=?,address=?,phone=?,manager=?,status=?,revenue=?,orders=?,rating=?,opened=? WHERE id=?',(d['name'],d['short'] or d['city'],d['code'],d['city'],d['address'],d['phone'],d['manager'],d['status'],d['revenue'],d['orders'],d['rating'],d['opened'] or stamp()[:10],item_id)); con.commit()
=======
    require(user,['Super Admin','Franchise Owner']); scope(user,item_id); d=model_data(body); con=db()
    existing=con.execute('SELECT franchiseOwnerId FROM branches WHERE id=?',(item_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'Branch not found')
    owner_id=user['id'] if user['role']=='Franchise Owner' else d.get('franchiseOwnerId')
    if owner_id and not con.execute("SELECT id FROM users WHERE id=? AND role='Franchise Owner' AND status='Active'",(owner_id,)).fetchone():
        con.close(); raise HTTPException(422,'Select an active franchise owner')
    try:
        cur=con.execute('UPDATE branches SET name=?,short=?,code=?,city=?,address=?,phone=?,manager=?,status=?,revenue=?,orders=?,rating=?,opened=?,franchiseOwnerId=? WHERE id=?',(d['name'],d['short'] or d['city'],d['code'],d['city'],d['address'],d['phone'],d['manager'],d['status'],d['revenue'],d['orders'],d['rating'],d['opened'] or stamp()[:10],owner_id,item_id)); con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'Branch code already exists')
>>>>>>> 6ec5001 (Updated project files)
    row=con.execute('SELECT * FROM branches WHERE id=?',(item_id,)).fetchone(); con.close()
    if not cur.rowcount: raise HTTPException(404,'Branch not found')
    return dict(row)
@app.delete('/api/branches/{item_id}')
def delete_branch(item_id:str,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner']); con=db()
    if con.execute('SELECT 1 FROM orders WHERE branchId=? LIMIT 1',(item_id,)).fetchone(): con.close(); raise HTTPException(409,'Branch has orders and cannot be deleted')
    cur=con.execute('DELETE FROM branches WHERE id=?',(item_id,)); con.commit(); con.close()
    if not cur.rowcount: raise HTTPException(404,'Branch not found')
    return {'ok':True}
@app.get('/api/menu')
def get_menu(user=Depends(current_user)):
    return rows('SELECT * FROM menu_items ORDER BY name',convert=clean_menu)
@app.post('/api/menu')
def add_menu(body:MenuIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); d=body.model_dump(); d['id']='m'+uuid4().hex[:8]; con=db(); con.execute('INSERT INTO menu_items VALUES(?,?,?,?,?,?,?,?,?,?,?)',(d['id'],d['name'],d['category'],d['price'],d['emoji'],d['description'],int(d['veg']),d['sold'],json.dumps(d['branches']),int(d['available']),d['image'])); con.commit(); con.close(); return d
@app.put('/api/menu/{item_id}')
def update_menu(item_id:str,body:MenuIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); d=body.model_dump()
    if user['role']=='Branch Manager' and not set(d['branches']).issubset({user['branchId']}): raise HTTPException(403,'Menu changes must be limited to your branch')
    con=db(); cur=con.execute('UPDATE menu_items SET name=?,category=?,price=?,emoji=?,description=?,veg=?,sold=?,branches=?,available=?,image=? WHERE id=?',(d['name'],d['category'],d['price'],d['emoji'],d['description'],int(d['veg']),d['sold'],json.dumps(d['branches']),int(d['available']),d['image'],item_id)); con.commit(); con.close()
    if not cur.rowcount: raise HTTPException(404,'Menu item not found')
    return {'id':item_id,**d}
@app.delete('/api/menu/{item_id}')
def delete_menu(item_id:str,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); con=db(); cur=con.execute('DELETE FROM menu_items WHERE id=?',(item_id,)); con.commit(); con.close()
    if not cur.rowcount: raise HTTPException(404,'Menu item not found')
    return {'ok':True}
@app.get('/api/users')
def get_users(user=Depends(current_user)):
<<<<<<< HEAD
    if user['role'] not in ['Super Admin','Franchise Owner']: raise HTTPException(403,'Your role cannot view users')
    if user['role']=='Super Admin': return rows('SELECT * FROM users ORDER BY name',convert=user_dict)
    return rows("SELECT * FROM users WHERE branchId='all' OR branchId IN ('b1','b2','b3','b4') ORDER BY name",convert=user_dict)
@app.post('/api/users')
def add_user(body:UserIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner']); d=body.model_dump(); d['id']='u'+uuid4().hex[:8]; con=db()
    try: con.execute('INSERT INTO users(id,name,email,phone,role,branchId,status,lastLogin,password_hash) VALUES(?,?,?,?,?,?,?,?,?)',(d['id'],d['name'],d['email'].lower(),d['phone'],d['role'],d['branchId'],d['status'],'Never',hash_password(d['password']))); con.commit()
    except sqlite3.IntegrityError: con.close(); raise HTTPException(409,'Email already exists or branch is invalid')
    con.close(); d.pop('password'); d['lastLogin']='Never'; return d
@app.put('/api/users/{item_id}')
def update_user(item_id:str,body:UserIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner']); d=body.model_dump(); con=db(); cur=con.execute('UPDATE users SET name=?,email=?,phone=?,role=?,branchId=?,status=? WHERE id=?',(d['name'],d['email'].lower(),d['phone'],d['role'],d['branchId'],d['status'],item_id)); con.commit(); row=con.execute('SELECT * FROM users WHERE id=?',(item_id,)).fetchone(); con.close()
=======
    if user['role']=='Staff': return rows('SELECT * FROM users WHERE id=?',(user['id'],),convert=user_dict)
    require(user,['Super Admin'])
    return rows('SELECT * FROM users ORDER BY name',convert=user_dict)
@app.post('/api/users')
def add_user(body:UserIn,user=Depends(current_user)):
    require(user,['Super Admin']); d=model_data(body); validate_email(d['email']); validate_user_assignment(user,d['role'],d['branchId']); validate_employee_fields(d); d['id']='u'+uuid4().hex[:8]; con=db()
    try: con.execute('''INSERT INTO users(id,name,email,phone,role,branchId,status,lastLogin,password_hash,employeeId,designation,joiningDate)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)''',(d['id'],d['name'],d['email'].lower(),d['phone'],d['role'],d['branchId'],d['status'],'Never',hash_password(d['password']),d['employeeId'].strip() or None,d['designation'].strip(),d['joiningDate'])); con.commit()
    except sqlite3.IntegrityError: con.close(); raise HTTPException(409,'Email or employee ID already exists, or branch is invalid')
    con.close(); d.pop('password'); d['lastLogin']='Never'; return d
@app.put('/api/users/{item_id}')
def update_user(item_id:str,body:UserIn,user=Depends(current_user)):
    require(user,['Super Admin']); d=model_data(body); validate_email(d['email']); validate_user_assignment(user,d['role'],d['branchId']); validate_employee_fields(d); con=db(); existing=con.execute('SELECT role,branchId,employeeId,designation,joiningDate FROM users WHERE id=?',(item_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'User not found')
    if user['role']=='Franchise Owner' and (existing['role'] not in {'Branch Manager','Staff'} or existing['branchId'] not in allowed_branch_ids(user)):
        con.close(); raise HTTPException(403,'You cannot edit this user')
    if d['role'] in {'Branch Manager','Staff'}:
        employee_id=d['employeeId'].strip() or None
        designation=d['designation'].strip()
        joining_date=d['joiningDate']
    else:
        employee_id=existing['employeeId']; designation=existing['designation']; joining_date=existing['joiningDate']
    if existing['role']=='Franchise Owner' and d['role']!='Franchise Owner' and con.execute('SELECT 1 FROM branches WHERE franchiseOwnerId=? LIMIT 1',(item_id,)).fetchone():
        con.close(); raise HTTPException(409,'Reassign this owner’s branches before changing their role')
    try:
        cur=con.execute('UPDATE users SET name=?,email=?,phone=?,role=?,branchId=?,status=?,employeeId=?,designation=?,joiningDate=? WHERE id=?',
            (d['name'],d['email'].lower(),d['phone'],d['role'],d['branchId'],d['status'],employee_id,designation,joining_date,item_id))
        con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'Email or employee ID already exists')
    row=con.execute('SELECT * FROM users WHERE id=?',(item_id,)).fetchone(); con.close()
>>>>>>> 6ec5001 (Updated project files)
    if not cur.rowcount: raise HTTPException(404,'User not found')
    return user_dict(row)
@app.delete('/api/users/{item_id}')
def delete_user(item_id:str,user=Depends(current_user)):
    require(user,['Super Admin']);
    if user['id']==item_id: raise HTTPException(400,'You cannot delete your own account')
<<<<<<< HEAD
    con=db(); cur=con.execute('DELETE FROM users WHERE id=?',(item_id,)); con.commit(); con.close()
=======
    con=db(); existing=con.execute('SELECT role,branchId FROM users WHERE id=?',(item_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'User not found')
    if user['role']=='Franchise Owner' and (existing['role'] not in {'Branch Manager','Staff'} or existing['branchId'] not in allowed_branch_ids(user)):
        con.close(); raise HTTPException(403,'You cannot delete this user')
    if existing['role']=='Franchise Owner' and con.execute('SELECT 1 FROM branches WHERE franchiseOwnerId=? LIMIT 1',(item_id,)).fetchone():
        con.close(); raise HTTPException(409,'Reassign this owner’s branches before deleting the account')
    if existing['role'] in {'Branch Manager','Staff'}:
        con.execute("UPDATE users SET status='Inactive' WHERE id=?",(item_id,))
        con.execute('DELETE FROM sessions WHERE user_id=?',(item_id,))
        con.commit(); con.close(); return {'ok':True,'deactivated':True}
    cur=con.execute('DELETE FROM users WHERE id=?',(item_id,)); con.commit(); con.close()
>>>>>>> 6ec5001 (Updated project files)
    if not cur.rowcount: raise HTTPException(404,'User not found')
    return {'ok':True}

def employee_row(row):
    result=user_dict(row)
    result['employeeId']=result.get('employeeId') or ''
    return result

def people_manager(user):
    require(user,['Super Admin','Franchise Owner','Branch Manager'])

@app.get('/api/staff')
def get_staff(user=Depends(current_user)):
    con=db()
    found=con.execute('''SELECT u.*,b.name AS branchName,s.id AS shiftId,s.name AS shiftName,
        s.start_time AS shiftStart,s.end_time AS shiftEnd,s.break_minutes AS shiftBreakMinutes
        FROM users u LEFT JOIN branches b ON b.id=u.branchId
        LEFT JOIN employee_shifts es ON es.employee_id=u.id LEFT JOIN shifts s ON s.id=es.shift_id
        WHERE u.role IN ('Branch Manager','Staff') ORDER BY u.name''').fetchall()
    allowed=allowed_branch_ids(user)
    result=[employee_row(row) for row in found if row['branchId'] in allowed and
        (user['role']!='Staff' or row['id']==user['id'])]
    con.close()
    return result

@app.post('/api/staff')
def add_staff(body:StaffIn,user=Depends(current_user)):
    people_manager(user)
    data=model_data(body)
    if len(data['name'].strip())<2 or len(data['designation'].strip())<2:
        raise HTTPException(422,'Enter a valid name and designation')
    if user['role']=='Branch Manager' and not data['password']:
        raise HTTPException(422,'A password of at least 8 characters is required for a new staff account')
    if len(data['password'])<8: raise HTTPException(422,'A password of at least 8 characters is required')
    try: datetime.strptime(data['joiningDate'],'%Y-%m-%d')
    except ValueError: raise HTTPException(422,'Joining date must use YYYY-MM-DD format')
    scope(user,data['branchId'])
    if data['branchId']=='all': raise HTTPException(422,'Assign staff to a specific branch')
    validate_email(data['email'])
    staff_id='u'+uuid4().hex[:8]
    con=db()
    try:
        con.execute('''INSERT INTO users(id,name,email,phone,role,branchId,status,lastLogin,password_hash,employeeId,designation,joiningDate)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)''',(staff_id,data['name'].strip(),data['email'].strip().lower(),data['phone'].strip(),
            'Staff',data['branchId'],data['status'],'Never',hash_password(data['password']),data['employeeId'].strip(),
            data['designation'].strip(),data['joiningDate']))
        con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'Email or employee ID is already in use')
    row=con.execute('SELECT u.*,b.name AS branchName FROM users u LEFT JOIN branches b ON b.id=u.branchId WHERE u.id=?',(staff_id,)).fetchone()
    con.close(); result=employee_row(row); result.pop('password',None)
    return result

@app.put('/api/staff/{item_id}')
def update_staff(item_id:str,body:StaffIn,user=Depends(current_user)):
    people_manager(user)
    data=model_data(body)
    if len(data['name'].strip())<2 or len(data['designation'].strip())<2:
        raise HTTPException(422,'Enter a valid name and designation')
    try: datetime.strptime(data['joiningDate'],'%Y-%m-%d')
    except ValueError: raise HTTPException(422,'Joining date must use YYYY-MM-DD format')
    validate_email(data['email'])
    if data['branchId']=='all': raise HTTPException(422,'Assign staff to a specific branch')
    scope(user,data['branchId'])
    con=db(); existing=con.execute('SELECT id,role,branchId FROM users WHERE id=?',(item_id,)).fetchone()
    if not existing or existing['role'] not in {'Branch Manager','Staff'}:
        con.close(); raise HTTPException(404,'Staff member not found')
    scope(user,existing['branchId'])
    if user['role']=='Branch Manager' and existing['role']!='Staff':
        con.close(); raise HTTPException(403,'Branch managers can only update staff accounts')
    try:
        con.execute('''UPDATE users SET name=?,email=?,phone=?,branchId=?,status=?,employeeId=?,designation=?,joiningDate=? WHERE id=?''',
            (data['name'].strip(),data['email'].strip().lower(),data['phone'].strip(),data['branchId'],data['status'],
            data['employeeId'].strip(),data['designation'].strip(),data['joiningDate'],item_id))
        if data['password']:
            if len(data['password'])<8: con.close(); raise HTTPException(422,'Password must contain at least 8 characters')
            con.execute('UPDATE users SET password_hash=? WHERE id=?',(hash_password(data['password']),item_id))
        con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'Email or employee ID is already in use')
    row=con.execute('SELECT u.*,b.name AS branchName FROM users u LEFT JOIN branches b ON b.id=u.branchId WHERE u.id=?',(item_id,)).fetchone()
    con.close(); return employee_row(row)

@app.delete('/api/staff/{item_id}')
def deactivate_staff(item_id:str,user=Depends(current_user)):
    people_manager(user)
    con=db()
    existing=con.execute('SELECT role,branchId FROM users WHERE id=?',(item_id,)).fetchone()
    if not existing or existing['role'] not in {'Branch Manager','Staff'}:
        con.close(); raise HTTPException(404,'Staff member not found')
    try:
        scope(user,existing['branchId'])
    except HTTPException:
        con.close()
        raise
    if user['role']=='Branch Manager' and existing['role']!='Staff':
        con.close(); raise HTTPException(403,'Branch managers can only deactivate staff accounts')
    con.execute("UPDATE users SET status='Inactive' WHERE id=?",(item_id,))
    con.execute('DELETE FROM sessions WHERE user_id=?',(item_id,))
    con.commit(); con.close()
    return {'ok':True,'deactivated':True}

def valid_time(value,label):
    if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',value):
        raise HTTPException(422,f'{label} must use HH:MM format')

def shift_record(row):
    result=dict(row)
    result['start']=result.pop('start_time')
    result['end']=result.pop('end_time')
    result['breakMinutes']=result.pop('break_minutes')
    return result

@app.get('/api/shifts')
def get_shifts(branchId:str|None=Query(default=None),user=Depends(current_user)):
    allowed=allowed_branch_ids(user)
    if branchId:
        scope(user,branchId)
        allowed={branchId}
    con=db()
    if user['role']=='Staff':
        found=con.execute('''SELECT s.* FROM shifts s JOIN employee_shifts es ON es.shift_id=s.id
            WHERE es.employee_id=? ORDER BY s.name''',(user['id'],)).fetchall()
    else:
        found=con.execute('SELECT * FROM shifts ORDER BY branchId,name').fetchall()
    result=[shift_record(row) for row in found if row['branchId'] in allowed]
    assignments=con.execute('''SELECT es.employee_id AS employeeId,es.shift_id AS shiftId,u.name,u.employeeId AS employeeCode,
        u.branchId,b.name AS branchName FROM employee_shifts es JOIN users u ON u.id=es.employee_id
        JOIN branches b ON b.id=u.branchId ORDER BY u.name''').fetchall()
    for shift in result:
        shift['employees']=[dict(item) for item in assignments if item['shiftId']==shift['id'] and item['branchId']==shift['branchId'] and item['branchId'] in allowed]
    con.close()
    return result

@app.post('/api/shifts')
def add_shift(body:ShiftIn,user=Depends(current_user)):
    people_manager(user); scope(user,body.branchId)
    if len(body.name.strip())<2: raise HTTPException(422,'Enter a valid shift name')
    valid_time(body.start,'Start time'); valid_time(body.end,'End time')
    if body.start==body.end: raise HTTPException(422,'Shift start and end times must be different')
    shift_id='sh-'+uuid4().hex[:10]; con=db()
    try:
        con.execute('INSERT INTO shifts(id,branchId,name,start_time,end_time,break_minutes,created_at) VALUES(?,?,?,?,?,?,?)',
            (shift_id,body.branchId,body.name.strip(),body.start,body.end,body.breakMinutes,stamp())); con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'A shift with this name already exists at the branch')
    row=con.execute('SELECT * FROM shifts WHERE id=?',(shift_id,)).fetchone(); con.close(); return shift_record(row)

@app.put('/api/shifts/{shift_id}')
def update_shift(shift_id:str,body:ShiftIn,user=Depends(current_user)):
    people_manager(user); scope(user,body.branchId)
    if len(body.name.strip())<2: raise HTTPException(422,'Enter a valid shift name')
    valid_time(body.start,'Start time'); valid_time(body.end,'End time')
    if body.start==body.end: raise HTTPException(422,'Shift start and end times must be different')
    con=db(); existing=con.execute('SELECT * FROM shifts WHERE id=?',(shift_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'Shift not found')
    scope(user,existing['branchId'])
    if existing['branchId']!=body.branchId and con.execute('SELECT 1 FROM employee_shifts WHERE shift_id=? LIMIT 1',(shift_id,)).fetchone():
        con.close(); raise HTTPException(409,'Unassign employees before moving a shift to another branch')
    try:
        con.execute('UPDATE shifts SET branchId=?,name=?,start_time=?,end_time=?,break_minutes=? WHERE id=?',
            (body.branchId,body.name.strip(),body.start,body.end,body.breakMinutes,shift_id)); con.commit()
    except sqlite3.IntegrityError:
        con.close(); raise HTTPException(409,'A shift with this name already exists at the branch')
    row=con.execute('SELECT * FROM shifts WHERE id=?',(shift_id,)).fetchone(); con.close(); return shift_record(row)

@app.delete('/api/shifts/{shift_id}')
def delete_shift(shift_id:str,user=Depends(current_user)):
    people_manager(user); con=db(); existing=con.execute('SELECT branchId FROM shifts WHERE id=?',(shift_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'Shift not found')
    scope(user,existing['branchId'])
    assigned=con.execute('SELECT 1 FROM employee_shifts WHERE shift_id=? LIMIT 1',(shift_id,)).fetchone()
    if assigned: con.close(); raise HTTPException(409,'Reassign employees before deleting this shift')
    con.execute('DELETE FROM shifts WHERE id=?',(shift_id,)); con.commit(); con.close(); return {'ok':True}

@app.put('/api/shifts/assignments/{employee_id}')
def assign_shift(employee_id:str,body:ShiftAssignmentIn,user=Depends(current_user)):
    people_manager(user); con=db()
    employee=con.execute("SELECT id,role,branchId,status FROM users WHERE id=?",(employee_id,)).fetchone()
    if not employee or employee['role'] not in {'Branch Manager','Staff'} or employee['status']!='Active':
        con.close(); raise HTTPException(404,'Active staff member not found')
    scope(user,employee['branchId'])
    if body.shiftId:
        shift=con.execute('SELECT id,branchId FROM shifts WHERE id=?',(body.shiftId,)).fetchone()
        if not shift: con.close(); raise HTTPException(404,'Shift not found')
        scope(user,shift['branchId'])
        if shift['branchId']!=employee['branchId']: con.close(); raise HTTPException(422,'Shift must belong to the employee branch')
        con.execute('''INSERT INTO employee_shifts(employee_id,shift_id,assigned_at) VALUES(?,?,?)
            ON CONFLICT(employee_id) DO UPDATE SET shift_id=excluded.shift_id,assigned_at=excluded.assigned_at''',
            (employee_id,body.shiftId,stamp()))
    else:
        con.execute('DELETE FROM employee_shifts WHERE employee_id=?',(employee_id,))
    con.commit(); con.close(); return {'employeeId':employee_id,'shiftId':body.shiftId}

@app.get('/api/leaves')
def get_leaves(user=Depends(current_user)):
    allowed=allowed_branch_ids(user); con=db()
    found=con.execute('''SELECT l.id,l.employee_id AS employeeId,u.employeeId AS employeeCode,u.name,l.branchId,b.name AS branchName,
        l.leave_type AS leaveType,l.start_date AS startDate,l.end_date AS endDate,l.reason,l.status,
        l.reviewed_by AS reviewedBy,r.name AS reviewerName,l.reviewed_at AS reviewedAt,l.created_at AS createdAt
        FROM leave_requests l JOIN users u ON u.id=l.employee_id JOIN branches b ON b.id=l.branchId
        LEFT JOIN users r ON r.id=l.reviewed_by ORDER BY l.created_at DESC''').fetchall()
    result=[dict(row) for row in found if row['branchId'] in allowed and
        (user['role']!='Staff' or row['employeeId']==user['id'])]
    con.close(); return result

@app.post('/api/leaves')
def submit_leave(body:LeaveIn,user=Depends(current_user)):
    require(user,['Staff'])
    try:
        start=datetime.strptime(body.startDate,'%Y-%m-%d').date()
        end=datetime.strptime(body.endDate,'%Y-%m-%d').date()
    except ValueError: raise HTTPException(422,'Leave dates must use YYYY-MM-DD format')
    if end<start or (end-start).days>90: raise HTTPException(422,'Choose a valid leave range of 90 days or less')
    con=db(); employee=con.execute("SELECT branchId FROM users WHERE id=? AND role='Staff'",(user['id'],)).fetchone()
    overlap=con.execute('''SELECT 1 FROM leave_requests WHERE employee_id=? AND status IN ('Pending','Approved')
        AND start_date<=? AND end_date>=? LIMIT 1''',(user['id'],body.endDate,body.startDate)).fetchone()
    if overlap: con.close(); raise HTTPException(409,'This request overlaps an existing pending or approved leave')
    request_id='leave-'+uuid4().hex[:10]
    con.execute('''INSERT INTO leave_requests(id,employee_id,branchId,leave_type,start_date,end_date,reason,status,created_at)
        VALUES(?,?,?,?,?,?,?,'Pending',?)''',(request_id,user['id'],employee['branchId'],body.leaveType.strip(),body.startDate,body.endDate,body.reason.strip(),stamp()))
    con.commit(); con.close(); return {'id':request_id,'employeeId':user['id'],'branchId':employee['branchId'],'leaveType':body.leaveType.strip(),'startDate':body.startDate,'endDate':body.endDate,'reason':body.reason.strip(),'status':'Pending'}

@app.patch('/api/leaves/{leave_id}')
def decide_leave(leave_id:str,body:LeaveDecisionIn,user=Depends(current_user)):
    people_manager(user); con=db(); request=con.execute('SELECT * FROM leave_requests WHERE id=?',(leave_id,)).fetchone()
    if not request: con.close(); raise HTTPException(404,'Leave request not found')
    scope(user,request['branchId'])
    if request['status']!='Pending': con.close(); raise HTTPException(409,'Only pending leave requests can be reviewed')
    if body.status=='Approved':
        conflicts=con.execute('''SELECT attendance_date,status FROM attendance_records
            WHERE employee_id=? AND attendance_date BETWEEN ? AND ? AND status IN ('Present','Late','Half-day')''',
            (request['employee_id'],request['start_date'],request['end_date'])).fetchall()
        if conflicts:
            con.close(); raise HTTPException(409,'Leave overlaps attendance already recorded as worked')
    con.execute('UPDATE leave_requests SET status=?,reviewed_by=?,reviewed_at=? WHERE id=?',
        (body.status,user['id'],stamp(),leave_id))
    if body.status=='Approved':
        start=datetime.strptime(request['start_date'],'%Y-%m-%d').date()
        end=datetime.strptime(request['end_date'],'%Y-%m-%d').date()
        for offset in range((end-start).days+1):
            date=(start+timedelta(days=offset)).isoformat()
            existing=con.execute('SELECT * FROM attendance_records WHERE employee_id=? AND attendance_date=?',(request['employee_id'],date)).fetchone()
            record_id=f"att-{request['employee_id']}-{date}"
            con.execute('''INSERT INTO attendance_records(id,employee_id,branchId,attendance_date,status,check_in,check_out,updated_by,updated_at,working_minutes)
                VALUES(?,?,?,?,?,'','',?,?,0) ON CONFLICT(employee_id,attendance_date) DO UPDATE SET
                status='On Leave',check_in='',check_out='',updated_by=excluded.updated_by,updated_at=excluded.updated_at,working_minutes=0''',
                (record_id,request['employee_id'],request['branchId'],date,'On Leave',user['id'],stamp()))
            saved=con.execute('SELECT id FROM attendance_records WHERE employee_id=? AND attendance_date=?',(request['employee_id'],date)).fetchone()
            con.execute('''INSERT INTO attendance_history(id,attendance_id,employee_id,branchId,attendance_date,old_status,new_status,
                old_check_in,new_check_in,old_check_out,new_check_out,working_minutes,changed_by,changed_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',(uuid4().hex,saved['id'],request['employee_id'],request['branchId'],date,
                existing['status'] if existing else None,'On Leave',existing['check_in'] if existing else None,'',
                existing['check_out'] if existing else None,'',0,user['id'],stamp()))
    con.commit(); con.close(); return {'id':leave_id,'status':body.status}
@app.get('/api/orders')
def get_orders(user=Depends(current_user)):
    con=db()
    if user['role']=='Super Admin': found=con.execute('SELECT * FROM orders ORDER BY date DESC').fetchall()
    elif user['role']=='Franchise Owner':
        allowed=allowed_branch_ids(user)
        if not allowed: con.close(); return []
        marks=','.join('?' for _ in allowed)
        found=con.execute(f'SELECT * FROM orders WHERE branchId IN ({marks}) ORDER BY date DESC',tuple(allowed)).fetchall()
    else: found=con.execute('SELECT * FROM orders WHERE branchId=? ORDER BY date DESC',(user['branchId'],)).fetchall()
    result=[]
    for row in found:
        d=dict(row); d['isSample']=bool(d.pop('is_sample',0)); d['lines']=[dict(x) for x in con.execute('SELECT itemId,name,price,qty FROM order_items WHERE order_id=?',(d['id'],)).fetchall()]; result.append(d)
    con.close(); return result
@app.get('/api/dashboard')
def dashboard(period:str=Query(default='daily',alias='range'),user=Depends(current_user)):
    if period not in {'daily','weekly','monthly'}: raise HTTPException(400,'Invalid analytics range')
    now=datetime.now().astimezone(); today=now.date(); start=(today-timedelta(days=6) if period=='daily' else today-timedelta(days=55) if period=='weekly' else today.replace(day=1))
    con=db()
    if user['role']=='Super Admin': branches=[dict(r) for r in con.execute('SELECT * FROM branches').fetchall()]
    elif user['role']=='Franchise Owner': branches=[dict(r) for r in con.execute('SELECT * FROM branches WHERE franchiseOwnerId=?',(user['id'],)).fetchall()]
    else: branches=[dict(r) for r in con.execute('SELECT * FROM branches WHERE id=?',(user['branchId'],)).fetchall()]
    ids=[b['id'] for b in branches]
    if not ids: con.close(); return {'revenue':0,'totalOrders':0,'active':0,'rating':0,'orders':[],'sales':[],'topItems':[],'activities':[]}
    marks=','.join('?' for _ in ids)
    orders=[dict(r) for r in con.execute(f'SELECT * FROM orders WHERE branchId IN ({marks}) ORDER BY date DESC',ids).fetchall()]
    for o in orders: o['lines']=[dict(x) for x in con.execute('SELECT itemId,name,price,qty FROM order_items WHERE order_id=?',(o['id'],)).fetchall()]
    month_start=today.replace(day=1).isoformat()
    month_orders=[o for o in orders if o['status']!='Cancelled' and o['date'][:10]>=month_start]
    revenue=round(sum(o['total'] for o in month_orders),2)
    if period=='daily': buckets=[(today-timedelta(days=i)) for i in reversed(range(7))]; keys=[d.isoformat() for d in buckets]; labels=[d.strftime('%a') for d in buckets]
    elif period=='weekly': buckets=[start+timedelta(days=7*i) for i in range(8)]; keys=[d.isoformat() for d in buckets]; labels=[f'W{i+1}' for i in range(8)]
    else:
        buckets=[]; d=today.replace(day=1)
        while d<=today:
            buckets.append(d); d=(d.replace(day=28)+timedelta(days=4)).replace(day=1)
        keys=[d.strftime('%Y-%m') for d in buckets]; labels=[d.strftime('%b') for d in buckets]
    sales=[]
    for i,key in enumerate(keys):
        if period=='daily': total=sum(o['total'] for o in orders if o['status']!='Cancelled' and o['date'][:10]==key)
        elif period=='weekly':
            end=(buckets[i]+timedelta(days=6)).isoformat()
            total=sum(o['total'] for o in orders if o['status']!='Cancelled' and key<=o['date'][:10]<=end)
        else: total=sum(o['total'] for o in orders if o['status']!='Cancelled' and o['date'][:7]==key)
        sales.append({'label':labels[i],'sales':round(total,2)})
    sold={}
    for o in orders:
        if o['status']=='Cancelled': continue
        for line in o['lines']: sold[line['itemId']]=sold.get(line['itemId'],0)+line['qty']
    menu={r['id']:dict(r) for r in con.execute('SELECT id,name,emoji FROM menu_items').fetchall()}
    topItems=sorted([{'id':k,'name':menu.get(k,{}).get('name',k),'emoji':menu.get(k,{}).get('emoji','🍽️'),'units':v} for k,v in sold.items()],key=lambda x:x['units'],reverse=True)[:5]
    activities=[]
    for o in orders[:6]:
        b=next((b for b in branches if b['id']==o['branchId']),{})
        activities.append({'id':o['id'],'type':'order','text':f"Order {o['id']} {o['status'].lower()} at {b.get('short','branch')} · {o['customer']}",'time':o['date']})
    result={'revenue':revenue,'totalOrders':len(month_orders),'active':sum(b['status']=='Active' for b in branches),'rating':round(sum(b['rating'] for b in branches if b['rating'])/max(1,sum(bool(b['rating']) for b in branches)),1),'orders':orders,'sales':sales,'topItems':topItems,'activities':activities,'branchRevenue':[{'id':b['id'],'name':b.get('short') or b['name'],'revenue':round(sum(o['total'] for o in month_orders if o['branchId']==b['id']),2)} for b in branches]}
    con.close(); return result
@app.post('/api/assistant/ask')
def assistant_ask(body:QuestionIn,user=Depends(current_user)):
    q=body.question.strip().lower(); con=db()
    if user['role']=='Super Admin': branches=[dict(r) for r in con.execute('SELECT * FROM branches').fetchall()]
    elif user['role']=='Franchise Owner': branches=[dict(r) for r in con.execute('SELECT * FROM branches WHERE franchiseOwnerId=?',(user['id'],)).fetchall()]
    else: branches=[dict(r) for r in con.execute('SELECT * FROM branches WHERE id=?',(user['branchId'],)).fetchall()]
    ids=[b['id'] for b in branches]; marks=','.join('?' for _ in ids)
    orders=[dict(r) for r in con.execute(f'SELECT * FROM orders WHERE branchId IN ({marks}) ORDER BY date DESC',ids).fetchall()] if ids else []
    for o in orders: o['lines']=[dict(x) for x in con.execute('SELECT itemId,name,price,qty FROM order_items WHERE order_id=?',(o['id'],)).fetchall()]
    bnames={b['id']:b['name'] for b in branches}; today=datetime.now().astimezone().date(); month_start=today.replace(day=1)
    month=[o for o in orders if o['status']!='Cancelled' and datetime.fromisoformat(o['date']).date()>=month_start]
    active=[o for o in orders if o['status'] in {'Placed','Preparing','Ready'}]
    low=q
    if any(x in low for x in ['revenue','sales','earning','income']):
        if any(x in low for x in ['today','today\'s']): chosen=[o for o in orders if o['status']!='Cancelled' and datetime.fromisoformat(o['date']).date()==today]; period='today'
        else: chosen=month; period='this month'
        answer=f"Your permitted branches recorded ₹{sum(o['total'] for o in chosen):,.2f} in {period} from {len(chosen)} non-cancelled orders."
    elif any(x in low for x in ['top selling','top-selling','best selling','popular item','most sold']):
        units={}
        for o in orders:
            if o['status']!='Cancelled':
                for line in o['lines']: units[line['name']]=units.get(line['name'],0)+line['qty']
        best=sorted(units.items(),key=lambda x:x[1],reverse=True)[:5]
        answer='Top items by units in saved orders: '+(', '.join(f'{n} ({u})' for n,u in best) if best else 'No order items found.')
    elif 'order' in low and any(x in low for x in ['active','pending','open','kitchen','status']):
        answer=f"There are {len(active)} active orders: {sum(o['status']=='Placed' for o in active)} placed, {sum(o['status']=='Preparing' for o in active)} preparing, and {sum(o['status']=='Ready' for o in active)} ready."
    elif any(x in low for x in ['branch','outlet','franchise','location']):
        lines=[]
        for b in branches:
            bo=[o for o in month if o['branchId']==b['id']]
            lines.append(f"{b['name']}: {len(bo)} orders, ₹{sum(o['total'] for o in bo):,.2f} sales")
        answer='Here is the current month summary for branches you can access: '+'; '.join(lines)
    elif any(x in low for x in ['rating','average rating']):
        rated=[b for b in branches if b['rating']]
        answer=f"The average branch rating for your permitted locations is {sum(b['rating'] for b in rated)/max(1,len(rated)):.1f}/5 across {len(rated)} rated branches."
    elif any(x in low for x in ['help','what can','ask','question']):
        answer='Ask me about saved order sales, today’s revenue, active order status, top-selling items, branch comparisons, or branch ratings. I can only report data you are permitted to see.'
    else:
        answer='I can answer questions about saved order sales, today’s revenue, active order status, top-selling items, branch comparisons, and branch ratings. Try asking one of those.'
    con.close(); return {'answer':answer,'asOf':stamp(),'scope':user['role']}
@app.post('/api/orders')
def add_order(body:OrderIn,user=Depends(current_user)):
    scope(user,body.branchId)
    if not body.lines: raise HTTPException(400,'At least one item is required')
    con=db(); con.execute('BEGIN IMMEDIATE')
    ids=[line.itemId for line in body.lines]; placeholders=','.join('?' for _ in ids); available={r['id']:r for r in con.execute(f'SELECT id,name,price,branches,available FROM menu_items WHERE id IN ({placeholders})',ids)}
    lines=[]; subtotal=0
    for line in body.lines:
        item=available.get(line.itemId)
        if not item or not item['available'] or body.branchId not in json.loads(item['branches']): con.rollback(); con.close(); raise HTTPException(400,f'{line.name} is unavailable at this branch')
        price=item['price']; lines.append((line.itemId,item['name'],price,line.qty)); subtotal+=price*line.qty
    tax=round(subtotal*.05,2); total=round(subtotal+tax,2); seq=con.execute("SELECT COALESCE(MAX(CAST(substr(id,9) AS INTEGER)),1000)+1 FROM orders WHERE id LIKE 'FO-%'").fetchone()[0]; order_id=f'FO-{datetime.now().strftime("%y%m")}-{seq}'; when=stamp()
    con.execute('INSERT INTO orders(id,customer,phone,branchId,type,payment,status,subtotal,tax,total,date,is_sample) VALUES(?,?,?,?,?,?,?,?,?,?,?,0)',(order_id,body.customer,body.phone,body.branchId,body.type,body.payment,'Placed',subtotal,tax,total,when)); con.executemany('INSERT INTO order_items(order_id,itemId,name,price,qty) VALUES(?,?,?,?,?)',[(order_id,*line) for line in lines]); con.commit(); result={'id':order_id,'customer':body.customer,'phone':body.phone,'branchId':body.branchId,'type':body.type,'payment':body.payment,'status':'Placed','subtotal':subtotal,'tax':tax,'total':total,'date':when,'isSample':False,'lines':[{'itemId':x[0],'name':x[1],'price':x[2],'qty':x[3]} for x in lines]}; con.close(); return result
@app.patch('/api/orders/{order_id}/status')
def set_status(order_id:str,body:StatusIn,user=Depends(current_user)):
    if body.status not in {'Placed','Preparing','Ready','Completed','Cancelled'}: raise HTTPException(400,'Invalid order status')
    con=db(); row=con.execute('SELECT branchId FROM orders WHERE id=?',(order_id,)).fetchone()
    if not row: con.close(); raise HTTPException(404,'Order not found')
<<<<<<< HEAD
    scope(user,row['branchId']); con.execute('UPDATE orders SET status=? WHERE id=?',(body.status,order_id)); con.commit(); con.close(); return {'id':order_id,'status':body.status}
=======
    scope(user,row['branchId'])
    current=con.execute('SELECT status FROM orders WHERE id=?',(order_id,)).fetchone()['status']
    transitions={'Placed':{'Preparing'},'Preparing':{'Ready'},'Ready':{'Completed'},'Completed':set(),'Cancelled':set()}
    if user['role'] in {'Super Admin','Franchise Owner','Branch Manager'}:
        transitions['Placed'].add('Cancelled'); transitions['Preparing'].add('Cancelled'); transitions['Ready'].add('Cancelled')
    if body.status!=current and body.status not in transitions[current]: con.close(); raise HTTPException(409,f'Cannot move an order from {current} to {body.status}')
    if body.status=='Completed' and current!='Completed':
        con.execute('BEGIN IMMEDIATE')
        latest=con.execute('SELECT status FROM orders WHERE id=?',(order_id,)).fetchone()['status']
        if latest!=current: con.rollback(); con.close(); raise HTTPException(409,'Order status changed; refresh and try again')
        lines=con.execute('SELECT itemId,qty FROM order_items WHERE order_id=?',(order_id,)).fetchall()
        for line in lines:
            recipe=con.execute('SELECT ingredient_name,quantity_per_serving,unit FROM branch_recipes WHERE menu_item_id=? AND branchId=?',(line['itemId'],row['branchId'])).fetchall()
            for ingredient in recipe:
                needed=ingredient['quantity_per_serving']*line['qty']
                stock=con.execute('SELECT id,quantity FROM inventory_items WHERE branchId=? AND lower(name)=lower(?) AND lower(unit)=lower(?)',(row['branchId'],ingredient['ingredient_name'],ingredient['unit'])).fetchone()
                if not stock:
                    con.rollback(); con.close(); raise HTTPException(409,f"No {ingredient['ingredient_name']} stock record exists for this outlet")
                if stock['quantity']<needed:
                    con.rollback(); con.close(); raise HTTPException(409,f"Not enough {ingredient['ingredient_name']} to complete this order")
                con.execute('UPDATE inventory_items SET quantity=quantity-?,updated_at=? WHERE id=?',(needed,stamp(),stock['id']))
                con.execute('INSERT INTO stock_movements VALUES(?,?,?,?,?,?)',(uuid4().hex,stock['id'],-needed,'Order consumption',order_id,stamp()))
    con.execute('UPDATE orders SET status=? WHERE id=?',(body.status,order_id)); con.commit(); con.close(); return {'id':order_id,'status':body.status}

@app.get('/api/inventory')
def get_inventory(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager'])
    ids=allowed_branch_ids(user); return rows('SELECT * FROM inventory_items ORDER BY name',convert=None) if user['role']=='Super Admin' else [r for r in rows('SELECT * FROM inventory_items ORDER BY name') if r['branchId'] in ids]
@app.post('/api/inventory')
def add_inventory(body:InventoryIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); scope(user,body.branchId); d=model_data(body); iid='inv-'+uuid4().hex[:10]; con=db(); con.execute('INSERT INTO inventory_items VALUES(?,?,?,?,?,?,?,?)',(iid,d['name'].strip(),d['category'],d['quantity'],d['unit'].strip(),d['minimum'],d['branchId'],stamp())); con.execute('INSERT INTO stock_movements VALUES(?,?,?,?,?,?)',(uuid4().hex,iid,d['quantity'],'Opening stock',None,stamp())); con.commit(); con.close(); return {'id':iid,**d}
@app.put('/api/inventory/{item_id}')
def update_inventory(item_id:str,body:InventoryIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); d=model_data(body); con=db(); old=con.execute('SELECT * FROM inventory_items WHERE id=?',(item_id,)).fetchone()
    if not old: con.close(); raise HTTPException(404,'Inventory item not found')
    scope(user,old['branchId'])
    if d['branchId']!=old['branchId']: con.close(); raise HTTPException(400,'Move stock by creating an item at the destination branch')
    delta=d['quantity']-old['quantity']; con.execute('UPDATE inventory_items SET name=?,category=?,quantity=?,unit=?,minimum=?,updated_at=? WHERE id=?',(d['name'].strip(),d['category'],d['quantity'],d['unit'].strip(),d['minimum'],stamp(),item_id))
    if delta: con.execute('INSERT INTO stock_movements VALUES(?,?,?,?,?,?)',(uuid4().hex,item_id,delta,'Manual adjustment',None,stamp()))
    con.commit(); con.close(); return {'id':item_id,**d}

@app.get('/api/recipes')
def get_recipes(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager','Staff']); allowed=allowed_branch_ids(user); data=rows('SELECT r.*,m.name AS menuName,b.name AS branchName FROM branch_recipes r JOIN menu_items m ON m.id=r.menu_item_id JOIN branches b ON b.id=r.branchId ORDER BY m.name,b.name,r.ingredient_name'); result={}
    for item in data:
        if item['branchId'] in allowed:
            key=f"{item['menu_item_id']}:{item['branchId']}"
            result.setdefault(key,{'menuItemId':item['menu_item_id'],'menuName':item['menuName'],'branchId':item['branchId'],'branchName':item['branchName'],'ingredients':[]})['ingredients'].append({'ingredientName':item['ingredient_name'],'quantityPerServing':item['quantity_per_serving'],'unit':item['unit']})
    return list(result.values())
@app.put('/api/recipes/{menu_item_id}/{branch_id}')
def save_recipe(menu_item_id:str,branch_id:str,body:RecipeIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager'])
    if not body.ingredients or len(body.ingredients)>40: raise HTTPException(422,'A recipe must have between 1 and 40 ingredients')
    scope(user,branch_id)
    con=db(); menu=con.execute('SELECT branches FROM menu_items WHERE id=?',(menu_item_id,)).fetchone()
    if not menu: con.close(); raise HTTPException(404,'Menu item not found')
    if branch_id not in json.loads(menu['branches']): con.close(); raise HTTPException(422,'Menu item is unavailable at this outlet')
    con.execute('BEGIN IMMEDIATE'); con.execute('DELETE FROM branch_recipes WHERE menu_item_id=? AND branchId=?',(menu_item_id,branch_id))
    for line in body.ingredients:
        con.execute('INSERT INTO branch_recipes VALUES(?,?,?,?,?,?)',(uuid4().hex,menu_item_id,branch_id,line.ingredientName.strip(),line.quantityPerServing,line.unit.strip()))
    con.commit(); con.close(); return {'menuItemId':menu_item_id,'ingredients':[model_data(line) for line in body.ingredients]}
@app.delete('/api/recipes/{menu_item_id}/{branch_id}')
def delete_recipe(menu_item_id:str,branch_id:str,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); scope(user,branch_id); con=db(); menu=con.execute('SELECT branches FROM menu_items WHERE id=?',(menu_item_id,)).fetchone()
    if not menu: con.close(); raise HTTPException(404,'Menu item not found')
    if branch_id not in json.loads(menu['branches']): con.close(); raise HTTPException(422,'Menu item is unavailable at this outlet')
    con.execute('DELETE FROM branch_recipes WHERE menu_item_id=? AND branchId=?',(menu_item_id,branch_id)); con.commit(); con.close(); return {'ok':True}

@app.get('/api/suppliers')
def get_suppliers(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); allowed=allowed_branch_ids(user); return [r for r in rows('SELECT * FROM suppliers ORDER BY name') if r['branchId'] in allowed]
@app.post('/api/suppliers')
def add_supplier(body:SupplierIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); scope(user,body.branchId); d=model_data(body); sid='sup-'+uuid4().hex[:10]; con=db(); con.execute('INSERT INTO suppliers VALUES(?,?,?,?,?,?,?)',(sid,d['name'].strip(),d['contact'].strip(),d['phone'],d['email'].strip().lower(),d['branchId'],d['status'])); con.commit(); con.close(); return {'id':sid,**d}

@app.get('/api/purchases')
def get_purchases(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); allowed=allowed_branch_ids(user); con=db(); found=con.execute('SELECT p.*,s.name AS supplierName FROM purchases p JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.created_at DESC').fetchall(); result=[]
    for p in found:
        d=dict(p)
        if d['branchId'] not in allowed: continue
        d['lines']=[dict(x) for x in con.execute('SELECT pi.*,i.name AS itemName,i.unit FROM purchase_items pi JOIN inventory_items i ON i.id=pi.inventory_id WHERE pi.purchase_id=?',(d['id'],)).fetchall()]; result.append(d)
    con.close(); return result
@app.post('/api/purchases')
def add_purchase(body:PurchaseIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); scope(user,body.branchId)
    if not body.lines or len(body.lines)>50: raise HTTPException(422,'A purchase must contain between 1 and 50 lines')
    con=db(); supplier=con.execute('SELECT branchId FROM suppliers WHERE id=?',(body.supplierId,)).fetchone()
    if not supplier or supplier['branchId']!=body.branchId: con.close(); raise HTTPException(422,'Choose a supplier assigned to this outlet')
    pid='PO-'+datetime.now().strftime('%y%m')+'-'+uuid4().hex[:6].upper(); con.execute('BEGIN IMMEDIATE'); con.execute('INSERT INTO purchases VALUES(?,?,?,?,?,?)',(pid,body.supplierId,body.branchId,'Draft',stamp(),None))
    for line in body.lines:
        item=con.execute('SELECT branchId FROM inventory_items WHERE id=?',(line.inventoryId,)).fetchone()
        if not item or item['branchId']!=body.branchId: con.rollback(); con.close(); raise HTTPException(422,'Purchase items must belong to the selected outlet')
        con.execute('INSERT INTO purchase_items VALUES(?,?,?,?,?)',(uuid4().hex,pid,line.inventoryId,line.quantity,line.unitCost))
    con.commit(); con.close(); return {'id':pid,'supplierId':body.supplierId,'branchId':body.branchId,'status':'Draft'}
@app.post('/api/purchases/{purchase_id}/receive')
def receive_purchase(purchase_id:str,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); con=db(); purchase=con.execute('SELECT * FROM purchases WHERE id=?',(purchase_id,)).fetchone()
    if not purchase: con.close(); raise HTTPException(404,'Purchase not found')
    scope(user,purchase['branchId'])
    if purchase['status']!='Draft': con.close(); raise HTTPException(409,'Only draft purchases can be received')
    con.execute('BEGIN IMMEDIATE'); lines=con.execute('SELECT * FROM purchase_items WHERE purchase_id=?',(purchase_id,)).fetchall()
    for line in lines:
        con.execute('UPDATE inventory_items SET quantity=quantity+?,updated_at=? WHERE id=?',(line['quantity'],stamp(),line['inventory_id']))
        con.execute('INSERT INTO stock_movements VALUES(?,?,?,?,?,?)',(uuid4().hex,line['inventory_id'],line['quantity'],'Purchase receipt',purchase_id,stamp()))
    con.execute("UPDATE purchases SET status='Received',received_at=? WHERE id=?",(stamp(),purchase_id)); con.commit(); con.close(); return {'id':purchase_id,'status':'Received'}

@app.get('/api/expenses')
def get_expenses(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); allowed=allowed_branch_ids(user)
    result=[]
    for row in rows('SELECT * FROM expenses ORDER BY spent_on DESC'):
        if row['branchId'] not in allowed: continue
        row['name']=row.get('name') or row['description']
        row['paymentMethod']=row.get('payment_method') or 'Unspecified'
        row['spentOn']=row['spent_on']
        result.append(row)
    return result
@app.post('/api/expenses')
def add_expense(body:ExpenseIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); scope(user,body.branchId); d=model_data(body); eid='exp-'+uuid4().hex[:10]
    name=d['name'].strip() or d['description'].strip()
    con=db(); con.execute('INSERT INTO expenses(id,branchId,category,description,amount,spent_on,created_by,name,payment_method) VALUES(?,?,?,?,?,?,?,?,?)',(eid,d['branchId'],d['category'],d['description'].strip(),d['amount'],d['spentOn'],user['id'],name,d['paymentMethod'])); con.commit(); con.close()
    return {'id':eid,**d,'name':name,'paymentMethod':d['paymentMethod'],'spentOn':d['spentOn'],'created_by':user['id']}
@app.put('/api/expenses/{expense_id}')
def update_expense(expense_id:str,body:ExpenseIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); d=model_data(body); con=db()
    existing=con.execute('SELECT branchId FROM expenses WHERE id=?',(expense_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'Expense not found')
    scope(user,existing['branchId']); scope(user,d['branchId'])
    name=d['name'].strip() or d['description'].strip()
    con.execute('UPDATE expenses SET branchId=?,category=?,description=?,amount=?,spent_on=?,name=?,payment_method=? WHERE id=?',(d['branchId'],d['category'],d['description'].strip(),d['amount'],d['spentOn'],name,d['paymentMethod'],expense_id))
    con.commit(); con.close()
    return {'id':expense_id,**d,'name':name,'paymentMethod':d['paymentMethod'],'spentOn':d['spentOn']}
@app.delete('/api/expenses/{expense_id}')
def delete_expense(expense_id:str,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); con=db()
    existing=con.execute('SELECT branchId FROM expenses WHERE id=?',(expense_id,)).fetchone()
    if not existing: con.close(); raise HTTPException(404,'Expense not found')
    scope(user,existing['branchId'])
    con.execute('DELETE FROM expenses WHERE id=?',(expense_id,)); con.commit(); con.close()
    return {'ok':True}

@app.get('/api/feedback')
def get_feedback(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager']); allowed=allowed_branch_ids(user); return [r for r in rows('SELECT * FROM customer_feedback ORDER BY created_at DESC') if r['branchId'] in allowed]
@app.post('/api/feedback')
def add_feedback(body:FeedbackIn,user=Depends(current_user)):
    scope(user,body.branchId); d=model_data(body); fid='fb-'+uuid4().hex[:10]; created=stamp(); con=db(); con.execute('INSERT INTO customer_feedback VALUES(?,?,?,?,?,?,?)',(fid,d['branchId'],d['customer'].strip(),d['rating'],d['comment'].strip(),created,'New')); con.execute('UPDATE branches SET rating=(SELECT ROUND(AVG(rating),1) FROM customer_feedback WHERE branchId=?) WHERE id=?',(d['branchId'],d['branchId'])); con.commit(); con.close(); return {'id':fid,**d,'created_at':created,'status':'New'}

@app.get('/api/attendance')
def get_attendance(startDate:str|None=Query(default=None),endDate:str|None=Query(default=None),branchId:str|None=Query(default=None),user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager','Staff'])
    start=startDate or endDate or datetime.now(timezone.utc).date().isoformat(); end=endDate or start
    try:
        start_day=datetime.strptime(start,'%Y-%m-%d').date(); end_day=datetime.strptime(end,'%Y-%m-%d').date()
    except ValueError: raise HTTPException(422,'Dates must use YYYY-MM-DD format')
    if end_day<start_day or (end_day-start_day).days>370: raise HTTPException(422,'Choose a valid attendance range of 370 days or less')
    allowed=allowed_branch_ids(user)
    if branchId: scope(user,branchId); allowed={branchId}
    con=db()
    found=con.execute('''SELECT a.id,a.employee_id AS employeeId,a.branchId,u.name,u.email,u.role,a.attendance_date AS date,
        u.employeeId AS employeeCode,u.designation,a.status,a.check_in AS checkIn,a.check_out AS checkOut,
        a.working_minutes AS workingMinutes,a.updated_at AS updatedAt,b.name AS branchName
        FROM attendance_records a JOIN users u ON u.id=a.employee_id JOIN branches b ON b.id=a.branchId
        WHERE a.attendance_date BETWEEN ? AND ? ORDER BY a.attendance_date DESC,u.name''',(start,end)).fetchall()
    result=[dict(row) for row in found if row['branchId'] in allowed and (user['role']!='Staff' or row['employeeId']==user['id'])]
    con.close(); return result

@app.post('/api/attendance')
def save_attendance(body:AttendanceIn,user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager'])
    try: datetime.strptime(body.date,'%Y-%m-%d')
    except ValueError: raise HTTPException(422,'Date must use YYYY-MM-DD format')
    for label,value in [('Check-in',body.checkIn),('Check-out',body.checkOut)]:
        if value and not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',value): raise HTTPException(422,f'{label} must use HH:MM format')
    status='On Leave' if body.status=='On leave' else body.status
    if status=='Late' and not body.checkIn: raise HTTPException(422,'Enter a check-in time for a late arrival')
    if body.checkOut and not body.checkIn: raise HTTPException(422,'Enter a check-in time before check-out')
    if status in {'Absent','On Leave'} and (body.checkIn or body.checkOut): raise HTTPException(422,'Absent and leave records cannot include check-in or check-out times')
    con=db(); employee=con.execute("SELECT id,branchId,role,status FROM users WHERE id=?",(body.employeeId,)).fetchone()
    if not employee or employee['role'] not in {'Branch Manager','Staff'} or employee['status']!='Active': con.close(); raise HTTPException(404,'Active branch employee not found')
    scope(user,employee['branchId']); record_id=f"att-{employee['id']}-{body.date}"
    shift=con.execute('''SELECT s.start_time,s.break_minutes FROM employee_shifts es JOIN shifts s ON s.id=es.shift_id
        WHERE es.employee_id=?''',(employee['id'],)).fetchone()
    if body.checkIn and shift and status=='Present' and body.checkIn>shift['start_time']: status='Late'
    working_minutes=0
    if body.checkIn and body.checkOut:
        start_minutes=sum(int(value)*factor for value,factor in zip(body.checkIn.split(':'),(60,1)))
        end_minutes=sum(int(value)*factor for value,factor in zip(body.checkOut.split(':'),(60,1)))
        if end_minutes<=start_minutes: end_minutes+=24*60
        working_minutes=max(0,end_minutes-start_minutes-(shift['break_minutes'] if shift else 0))
    old=con.execute('SELECT * FROM attendance_records WHERE employee_id=? AND attendance_date=?',(employee['id'],body.date)).fetchone()
    now=stamp()
    con.execute('''INSERT INTO attendance_records(id,employee_id,branchId,attendance_date,status,check_in,check_out,updated_by,updated_at,working_minutes)
        VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(employee_id,attendance_date) DO UPDATE SET
        status=excluded.status,check_in=excluded.check_in,check_out=excluded.check_out,updated_by=excluded.updated_by,
        updated_at=excluded.updated_at,working_minutes=excluded.working_minutes''',
        (record_id,employee['id'],employee['branchId'],body.date,status,body.checkIn,body.checkOut,user['id'],now,working_minutes))
    saved=con.execute('SELECT id FROM attendance_records WHERE employee_id=? AND attendance_date=?',(employee['id'],body.date)).fetchone()
    con.execute('''INSERT INTO attendance_history(id,attendance_id,employee_id,branchId,attendance_date,old_status,new_status,
        old_check_in,new_check_in,old_check_out,new_check_out,working_minutes,changed_by,changed_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',(uuid4().hex,saved['id'],employee['id'],employee['branchId'],body.date,
        old['status'] if old else None,status,old['check_in'] if old else None,body.checkIn,
        old['check_out'] if old else None,body.checkOut,working_minutes,user['id'],now))
    con.commit(); con.close(); return {'id':record_id,'employeeId':employee['id'],'branchId':employee['branchId'],'date':body.date,'status':status,'checkIn':body.checkIn,'checkOut':body.checkOut,'workingMinutes':working_minutes}

@app.get('/api/attendance/history')
def get_attendance_history(employeeId:str|None=Query(default=None),startDate:str|None=Query(default=None),endDate:str|None=Query(default=None),user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager','Staff'])
    start=startDate or endDate or '1900-01-01'; end=endDate or startDate or '9999-12-31'
    try:
        start_day=datetime.strptime(start,'%Y-%m-%d').date(); end_day=datetime.strptime(end,'%Y-%m-%d').date()
    except ValueError: raise HTTPException(422,'Dates must use YYYY-MM-DD format')
    if end_day<start_day or (end_day-start_day).days>370: raise HTTPException(422,'Choose a valid attendance history range of 370 days or less')
    if user['role']=='Staff': employeeId=user['id']
    con=db()
    query='''SELECT h.*,u.name,u.employeeId AS employeeCode,c.name AS changedByName FROM attendance_history h
        JOIN users u ON u.id=h.employee_id LEFT JOIN users c ON c.id=h.changed_by
        WHERE h.attendance_date BETWEEN ? AND ?'''
    args=[start,end]
    if employeeId: query+=' AND h.employee_id=?'; args.append(employeeId)
    query+=' ORDER BY h.changed_at DESC'
    found=con.execute(query,args).fetchall(); allowed=allowed_branch_ids(user)
    result=[dict(row) for row in found if row['branchId'] in allowed]
    if employeeId and not result:
        employee=con.execute('SELECT branchId FROM users WHERE id=?',(employeeId,)).fetchone()
        if employee: scope(user,employee['branchId'])
    con.close(); return result

@app.get('/api/alert-state')
def get_alert_state(user=Depends(current_user)):
    con=db(); found=con.execute('SELECT alert_id,is_read,is_dismissed FROM alert_states WHERE user_id=?',(user['id'],)).fetchall(); con.close()
    return {'readIds':[row['alert_id'] for row in found if row['is_read']],'dismissedIds':[row['alert_id'] for row in found if row['is_dismissed']]}

@app.post('/api/alert-state')
def save_alert_state(body:AlertStateIn,user=Depends(current_user)):
    if len(body.readIds)>2000 or len(body.dismissedIds)>2000 or any(len(value)>200 for value in body.readIds+body.dismissedIds): raise HTTPException(422,'Alert state payload is too large')
    read_ids=set(body.readIds); dismissed_ids=set(body.dismissedIds); con=db(); now=stamp()
    for alert_id in read_ids|dismissed_ids:
        con.execute('''INSERT INTO alert_states(user_id,alert_id,is_read,is_dismissed,updated_at) VALUES(?,?,?,?,?)
            ON CONFLICT(user_id,alert_id) DO UPDATE SET is_read=MAX(alert_states.is_read,excluded.is_read),
            is_dismissed=MAX(alert_states.is_dismissed,excluded.is_dismissed),updated_at=excluded.updated_at''',
            (user['id'],alert_id,int(alert_id in read_ids or alert_id in dismissed_ids),int(alert_id in dismissed_ids),now))
    con.commit(); con.close(); return {'ok':True}

@app.get('/api/monitoring/recommendations')
def recommendations(user=Depends(current_user)):
    require(user,['Super Admin','Franchise Owner','Branch Manager'])
    allowed=allowed_branch_ids(user); signals=[]; con=db(); inv=con.execute('SELECT i.*,b.name AS branchName FROM inventory_items i JOIN branches b ON b.id=i.branchId').fetchall()
    for item in inv:
        if item['branchId'] not in allowed or item['quantity']>item['minimum']: continue
        qty=max(item['minimum']*2-item['quantity'],item['minimum'])
        signals.append({'id':'stock:'+item['id'],'type':'Low stock','severity':'critical' if item['quantity']<=0 else 'warning','branchId':item['branchId'],'branch':item['branchName'],'title':f"{item['name']} needs replenishment",'evidence':f"{item['quantity']} {item['unit']} remain against a minimum of {item['minimum']} {item['unit']}.",'recommendation':f"Order about {qty:g} {item['unit']} to restore a two-minimum buffer.",'action':{'type':'reorder','inventoryId':item['id'],'suggestedQuantity':qty}})
    # Estimate ingredient demand from completed order history and branch-specific recipes.
    # Use a four-week lookback, then project the observed daily rate over the next week.
    window_start=(datetime.now(timezone.utc)-timedelta(days=28)).isoformat()
    demand_rows=con.execute('''SELECT o.branchId,oi.itemId,SUM(oi.qty) AS units,COUNT(DISTINCT o.id) AS order_count
        FROM orders o JOIN order_items oi ON oi.order_id=o.id
        WHERE o.status!='Cancelled' AND o.date>=? GROUP BY o.branchId,oi.itemId''',(window_start,)).fetchall()
    recipe_rows=con.execute('''SELECT r.branchId,r.menu_item_id,r.ingredient_name,r.quantity_per_serving,r.unit
        FROM branch_recipes r''').fetchall()
    branch_names={r['id']:r['name'] for r in con.execute('SELECT id,name FROM branches').fetchall()}
    stock_by_key={(r['branchId'],r['name'].casefold(),r['unit'].casefold()):r for r in inv}
    demand_by_key={}
    recipe_by_menu={}
    for recipe in recipe_rows:
        recipe_by_menu.setdefault((recipe['branchId'],recipe['menu_item_id']),[]).append(recipe)
    for sold in demand_rows:
        branch_id=sold['branchId']
        if branch_id not in allowed: continue
        for recipe in recipe_by_menu.get((branch_id,sold['itemId']),[]):
            key=(branch_id,recipe['ingredient_name'].casefold(),recipe['unit'].casefold())
            estimate=demand_by_key.setdefault(key,{'projected':0.0,'units':0})
            estimate['projected'] += float(sold['units'])*float(recipe['quantity_per_serving'])*7/28
            estimate['units'] += int(sold['units'])
    for key,estimate in demand_by_key.items():
        stock=stock_by_key.get(key)
        if not stock or estimate['projected']<=0:
            continue
        if stock['quantity'] > stock['minimum']+estimate['projected']:
            continue
        suggested=max(stock['minimum']*2,stock['minimum']+estimate['projected']*2-stock['quantity'])
        forecast_evidence=f" {estimate['units']} menu servings in the last 28 days imply about {estimate['projected']:.2f} {stock['unit']} demand over the next 7 days."
        recommendation=f"Review an order for about {suggested:.2f} {stock['unit']} to cover two weeks at the observed rate and retain the minimum buffer."
        existing=next((signal for signal in signals if signal['id']=='stock:'+stock['id']),None)
        if existing:
            existing['type']='Demand Planning Agent'
            existing['evidence'] += forecast_evidence
            existing['recommendation']=recommendation
            existing['action']['suggestedQuantity']=round(suggested,2)
        else:
            signals.append({'id':'demand:'+stock['id'],'type':'Demand Planning Agent','severity':'warning','branchId':stock['branchId'],'branch':branch_names.get(stock['branchId'],stock['branchId']),'title':f"Plan {stock['name']} replenishment",'evidence':f"{estimate['units']} menu servings in the last 28 days imply about {estimate['projected']:.2f} {stock['unit']} demand over the next 7 days. Current stock is {stock['quantity']:g} {stock['unit']}.",'recommendation':recommendation,'action':{'type':'reorder','inventoryId':stock['id'],'suggestedQuantity':round(suggested,2)}})
    feedback=con.execute('SELECT f.*,b.name AS branchName FROM customer_feedback f JOIN branches b ON b.id=f.branchId WHERE f.rating<=2 ORDER BY f.created_at DESC LIMIT 20').fetchall()
    for item in feedback:
        if item['branchId'] in allowed: signals.append({'id':'feedback:'+item['id'],'type':'Customer feedback','severity':'warning','branchId':item['branchId'],'branch':item['branchName'],'title':f"Low customer rating at {item['branchName']}",'evidence':f"{item['rating']}/5 from {item['customer']}: {item['comment']}",'recommendation':'Review the comment with the branch manager and record a response.'})
    now=datetime.now(timezone.utc).date(); start=now-timedelta(days=14); sales=con.execute("SELECT o.*,b.name AS branchName FROM orders o JOIN branches b ON b.id=o.branchId WHERE o.status!='Cancelled' AND o.date>=? ORDER BY o.date DESC",(start.isoformat(),)).fetchall()
    for branch_id in allowed:
        branch_sales=[o for o in sales if o['branchId']==branch_id]
        current=sum(o['total'] for o in branch_sales if datetime.fromisoformat(o['date']).date()>now-timedelta(days=7))
        previous=sum(o['total'] for o in branch_sales if now-timedelta(days=14)<datetime.fromisoformat(o['date']).date()<=now-timedelta(days=7))
        if previous>=1000 and current<=previous*.65:
            branch_name=next((o['branchName'] for o in branch_sales),branch_id)
            signals.append({'id':'sales-drop:'+branch_id,'type':'Sales trend','severity':'warning','branchId':branch_id,'branch':branch_name,'title':f'Sales declined at {branch_name}','evidence':f"₹{current:,.0f} in the latest 7 days versus ₹{previous:,.0f} in the prior 7 days.",'recommendation':'Review order volume, opening hours and customer feedback before changing staffing or menu plans.'})
    con.close(); return {'generatedAt':stamp(),'mode':'rules','signals':signals}
>>>>>>> 6ec5001 (Updated project files)
