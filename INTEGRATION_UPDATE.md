# Integration update

## Run on Windows

Extract to a new folder. Keep a backup of your existing backend/franchiseops.db before replacing any files. To use your existing data, copy that database into the new backend folder while the server is stopped. Keep your existing backend/.env separately if you use payment or AI integrations.

From the extracted project folder, open two terminals.

Backend
    cd backend
    py -3.11 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --upgrade pip
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000

Frontend
    cd frontend
    npm install
    npm run dev

Open the URL shown by Vite, usually http://localhost:5173.

## Previous browser records

If you entered records in the older browser-only screens, open the same browser and localhost address used before. Sign in as Super Admin, open Settings > Profile and select Import records. This copies missing workflow records into the database without replacing matching records. Known sample complaints are skipped. Browser-local payroll previews are not imported.

## Notes

Preparation times are captured from new Preparing and Ready transitions. Earlier orders have no measured duration. Menu availability is per branch. Recipe costs require recorded recipes and received purchase prices with matching ingredient names and units.

Reports exclude orders marked as samples. Older unlabelled orders are included provisionally and can be reviewed in Order Management. Payment refunds and collections require actual payment records. No historical transactions or timings are generated.

The frontend production build and core API loads for the four demo roles were checked. Shared-record and branch-availability saves were checked with a temporary database. Full interactive browser flows were not verified.
