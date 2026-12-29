# Combined FranchiseOps source

The source combines the four supplied ZIPs. `main` is the starting point. The `nithya_update` ZIP matched `main` after excluding Python bytecode.

The combined application includes the payment, expiry, transfer and assistant features from `main`, the offers, reservations, customer agent and operations modules from `rani_update`, and the grouped navigation and staff pages from `updates_rk`.

`updates_rk` contained unresolved merge markers. The combined source uses the incoming side of those sections and retains the main payment checkout flow. Some of the RK management pages store their data in browser storage, as in that branch.

Inventory batches, expiry, wastage, stock adjustments, stock counts and transfers now use the shared inventory ledger. The inventory management screens open the same transfer and expiry workflows as the main inventory screens. Valuation uses the recorded cost of available batches and shows quantities without a recorded cost.

On startup, the app imports older Module 2 wastage and completed transfer records without deducting stock again. Older batch tables are retained under `legacy_module2_stock_batches` when present. Lots are imported only for items with no existing shared batches, so overlapping historical lots may need manual reconciliation. Browser records created by the earlier copy remain in that browser and are not imported automatically.

The frontend production build completed and the backend loaded with a newly seeded database. Individual workflows and external payment or AI services have not been verified end to end.

## Run locally

From the combined folder, open two terminals.

Backend

```powershell
python -m pip install -r backend/requirements.txt
python -m uvicorn main:app --reload --app-dir backend --host 127.0.0.1 --port 8765
```

Frontend

```powershell
cd frontend
npm install
npm run dev
```

Use the address printed by Vite. The API documentation is at http://127.0.0.1:8765/docs. The backend creates its local SQLite database on first startup. Configure external services using the examples in `backend/.env.example` if needed.

The ZIP contains source files. The GitHub repository has not been changed.
