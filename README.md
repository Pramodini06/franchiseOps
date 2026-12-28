FranchiseFoodOps – Milestone 3

Smart Franchise and Restaurant Operations Management System

FranchiseFoodOps is a web-based application designed to simplify and streamline restaurant and franchise operations. It provides centralized management of inventory, suppliers, expenses, food wastage, payments, expiry tracking, and business insights.

Milestone 3 focuses on enhancing the system with payment processing, automated expiry monitoring, AI-powered assistance, and improved operational management.

🚀 Key Features

1. Inventory Management

- Manage restaurant inventory and stock quantities.
- Track stock additions and deductions.
- Monitor available stock.
- Identify low-stock items.

2. Expiry Date Tracking

- Track expiry dates for inventory batches.
- Monitor products approaching their expiry dates.
- Generate expiry alerts and notifications.
- Maintain better control over perishable food items.

3. Payment Management

- Support multiple payment methods, including UPI and credit/debit cards.
- Integrate Razorpay payment services.
- Manage and track payment-related operations.

4. AI-Powered Business Assistant

- Integrated Google Gemini API.
- AI chatbot for assisting with business-related queries.
- Provides an interactive way to access business insights and assistance.

5. Stock Transfer Management

- Support stock transfers between franchise branches.
- Improve stock distribution and inventory coordination.

6. Offers Management

- Manage restaurant offers and promotional activities.
- Support centralized offer-related operations.

7. Business Monitoring

- Expense management.
- Food wastage management.
- Supplier management.
- Recipe and food cost management.
- Low-stock and expiry notifications.
- Business reports and insights.

🛠️ Technology Stack

Frontend

- React.js
- JavaScript
- Tailwind CSS
- Vite

Backend

- Python
- FastAPI
- REST APIs

Database

- MySQL

Integrations

- Google Gemini API
- Razorpay Payment Gateway

📂 Project Structure

FranchiseFoodOps/
│
├── backend/
│   ├── main.py
│   ├── expiry.py
│   ├── payments.py
│   ├── razorpay_service.py
│   ├── gemini.py
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── package-lock.json
│
└── README.md

⚙️ Installation and Setup

Prerequisites

- Python
- Node.js and npm
- MySQL
- Git

1. Clone the Repository

git clone https://github.com/Pramodini06/franchiseOps.git
cd franchiseOps

2. Backend Setup

cd backend
pip install -r requirements.txt

Configure the required environment variables in your local ".env" file, including database credentials and API keys.

Start the backend:

python -m uvicorn main:app --reload --port 8765

3. Frontend Setup

Open another terminal:

cd frontend
npm install
npm run dev

Open the frontend using the local URL displayed by Vite, usually:

http://localhost:5173

Backend API documentation:

http://127.0.0.1:8765/docs

🔐 Environment Configuration

Configure the required credentials locally:

- MySQL database configuration.
- Google Gemini API key.
- Razorpay API credentials.

Important: Never commit ".env" files or expose API keys in the public repository.

🎯 Milestone 3 Contributions

Milestone 3 enhanced the existing FranchiseFoodOps application through:

- Payment management with Razorpay integration.
- UPI and card payment options.
- Batch-level expiry tracking and notification functionality.
- Google Gemini API chatbot integration.
- Stock transfer and operational management enhancements.
- Backend API and module improvements.

🌟 Project Objective

The primary objective of FranchiseFoodOps is to provide a centralized, intelligent, and efficient platform for managing restaurant and franchise operations while reducing manual work, improving inventory accuracy, and supporting better business decisions.

---

Project: FranchiseFoodOps
Repository: "GitHub – FranchiseOps" (https://github.com/Pramodini06/franchiseOps)
Milestone: 3
