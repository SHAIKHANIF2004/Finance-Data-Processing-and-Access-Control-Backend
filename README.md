# 💰 Finance Dashboard API

A **scalable backend system** powering a financial dashboard with robust user management, transaction tracking, role-based access control, and real-time analytics.

Built with a production-ready architecture focusing on **performance, security, and maintainability**.

---

## 🚀 Tech Stack

- ⚡ Backend: Node.js, Express.js  
- 🗄️ Database: MongoDB, Mongoose  
- 🔐 Authentication: JSON Web Tokens (JWT)  
- 📡 Real-Time: Socket.io  
- 🧩 Architecture: ES Modules, RESTful APIs  

---

## 🌟 Key Features

### 👤 User & Role Management
- Role-Based Access Control (RBAC)
- Active / Inactive user states
- Secure authentication & authorization

### 💸 Financial Records
- Full CRUD operations (Income & Expenses)
- Filtering, pagination & sorting
- Soft deletion with audit tracking
- CSV import/export support

### 📊 Advanced Analytics
- Monthly financial trends
- Category-based breakdowns
- Dashboard summaries (income, expenses, balance)
- Recent activity tracking
- 📈 AI-based 3-month forecast (Linear Regression)

### ✅ Validation & Error Handling
- Centralized validation middleware
- Consistent API responses
- Global error handling system

---

## 🔐 Access Control (RBAC)

| Role        | Access Level |
|-------------|-------------|
| 👁️ Viewer   | View dashboard summaries only |
| 📊 Analyst  | View + filter transaction data |
| 🛠️ Admin    | Full control (users + records + audit logs) |

---

## ⚙️ Getting Started

### 1️⃣ Install Dependencies
```bash
npm install
```

### 2️⃣ Configure Environment
Create a `.env` file:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
JWT_EXPIRE=7d
NODE_ENV=development
```

### 3️⃣ Run the Server
```bash
npm run dev
```

📌 Note: The first registered user is automatically assigned as Admin.

---

## 🧪 API Testing

Run automated test suite:

```bash
node api-testing.js
```

✔️ Covers:
- Authentication flows  
- RBAC validation  
- CRUD operations  
- Edge cases  

---

## 📚 API Endpoints

### 🔑 Auth
- POST /api/auth/register → Register user  
- POST /api/auth/login → Login & get JWT  
- GET /api/auth/me → Get current user  

---

### 📊 Dashboard
- GET /api/dashboard/summary → Income, expenses, balance  
- GET /api/dashboard/by-category → Category breakdown  
- GET /api/dashboard/trends → Monthly trends  
- GET /api/dashboard/recent → Recent transactions  
- GET /api/dashboard/forecast → AI forecast  

---

### 💸 Records
- POST /api/records → Create record (Admin)  
- GET /api/records → List records (Analyst/Admin)  
- GET /api/records/:id → Record details  
- PUT /api/records/:id → Update record (Admin)  
- DELETE /api/records/:id → Soft delete (Admin)  
- POST /api/records/import → CSV import (Admin)  
- GET /api/records/export → Export CSV  

---

### 👥 Users (Admin Only)
- GET /api/users → List users  
- GET /api/users/:id → User details  
- PUT /api/users/:id → Update user  
- PATCH /api/users/:id/role → Change role  
- PATCH /api/users/:id/status → Toggle status  
- DELETE /api/users/:id → Delete user  

---

### 📝 Audit Logs (Admin)
- GET /api/audit → Track system activities  

---

## 🧠 Architecture Highlights

- ⚡ MongoDB Aggregation Pipelines for high-performance analytics  
- 🔒 Middleware-based Authorization for clean RBAC separation  
- 📦 Modular Code Structure for scalability  
- 📊 Precomputed Analytics APIs for faster dashboard load  

---

## ⚖️ Design Decisions & Tradeoffs

- Soft Deletes → Maintains audit integrity  
- First User = Admin → Simplifies onboarding  
- Enum-based Categories → Lightweight but less flexible  
- Aggregation over in-memory processing → Better performance  

---

## 🔮 Future Improvements

- Dynamic category management  
- Multi-currency support  
- GraphQL API layer  
- Advanced ML forecasting models  
- Docker + CI/CD integration  

---

## 👨‍💻 Author

**Shaik Abdul Hanif**  
🚀 Full Stack MERN Developer  

- 📧 Email: shaikhanif2004@gmail.com  
- 🔗 GitHub: https://github.com/SHAIKHANIF2004  

---

## ⭐ Support

If you like this project:
- ⭐ Star the repo  
- 🍴 Fork it  
- 🧠 Contribute  