# LeaveFlow

Full-stack leave management application built with **React.js**, **Node.js**, **Express.js**, and **PostgreSQL**, featuring role-based authentication for employees and managers, leave balance tracking, cancellation, and approval/rejection workflows with comments.

## Live Demo
- **Vercel:** https://hari-leaveflow.vercel.app/
- **GitHub Pages:** https://hariramayyasamy-source.github.io/leaveflow/

## Features
- **Role-Based Auth (JWT):** Separate permissions for `employee` (submit & cancel leave) and `manager` (approve/reject with comments).
- **Leave Balance Tracking:** Deducts approved leave days safely and validates available balance on submission.
- **Real-Time Status & Audit Comments:** Tracks `Pending`, `Approved`, `Rejected`, and `Cancelled` leave states.

## Setup

### 1. Database (PostgreSQL)
```bash
createdb leaveflow
psql -d leaveflow -f backend/schema.sql
```

### 2. Backend (Node.js + Express)
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
