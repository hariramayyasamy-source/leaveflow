import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import pg from "pg";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT || 5001);
const JWT_SECRET = process.env.JWT_SECRET || "leaveflow_dev_secret";
const DATABASE_URL = process.env.DATABASE_URL || "";

const pool = DATABASE_URL ? new pg.Pool({ connectionString: DATABASE_URL }) : null;

const memoryUsers = [
  {
    id: 1,
    name: "Hari Ram",
    title: "Fullstack Developer",
    department: "Product Engineering",
    email: "hari@leaveflow.dev",
    role: "employee",
    avatar: "./images/avatar-hari.jpg",
    leave_balance: 12,
    quotas: { "Casual Leave": 5, "Sick Leave": 4, "Earned Leave": 3 }
  },
  {
    id: 2,
    name: "Priya M.",
    title: "Engineering Manager",
    department: "Product Engineering",
    email: "manager@leaveflow.dev",
    role: "manager",
    avatar: "./images/avatar-priya.jpg",
    leave_balance: 18,
    quotas: { "Casual Leave": 6, "Sick Leave": 6, "Earned Leave": 6 }
  }
];

const memoryLeaves = [
  {
    id: 1,
    user_id: 1,
    employee_name: "Hari Ram",
    employee_avatar: "./images/avatar-hari.jpg",
    leave_type: "Casual Leave",
    start_date: "2026-12-24",
    end_date: "2026-12-25",
    days: 2,
    reason: "Family celebration out of town",
    status: "Pending",
    manager_comment: ""
  },
  {
    id: 2,
    user_id: 1,
    employee_name: "Hari Ram",
    employee_avatar: "./images/avatar-hari.jpg",
    leave_type: "Earned Leave",
    start_date: "2026-12-08",
    end_date: "2026-12-09",
    days: 2,
    reason: "Personal travel",
    status: "Approved",
    manager_comment: "Approved — sprint tasks covered."
  }
];

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Missing Bearer token" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: `Requires '${role}' role` });
    }
    next();
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "leaveflow-api" });
});

app.post("/api/auth/login", async (req, res) => {
  const role = req.body?.role === "manager" ? "manager" : "employee";
  let user;
  if (pool) {
    const { rows } = await pool.query("SELECT id, name, email, role, leave_balance FROM users WHERE role = $1 LIMIT 1", [role]);
    user = rows[0];
  } else {
    user = memoryUsers.find((u) => u.role === role);
  }
  if (!user) return res.status(404).json({ error: "User not found" });
  const token = jwt.sign({ id: user.id, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user });
});

app.get("/api/leaves", requireAuth, async (req, res) => {
  if (pool) {
    const { rows } = await pool.query(
      `SELECT lr.id, lr.user_id, u.name AS employee_name, lr.leave_type, lr.days, lr.reason, lr.status, lr.manager_comment, lr.created_at
       FROM leave_requests lr
       JOIN users u ON u.id = lr.user_id
       ORDER BY lr.id DESC`
    );
    const balRes = await pool.query("SELECT leave_balance FROM users WHERE id = $1", [req.user.id]);
    return res.json({ leaves: rows, leave_balance: balRes.rows[0]?.leave_balance ?? 0 });
  }
  const activeUser = memoryUsers.find((u) => u.id === req.user.id);
  const employeeUser = memoryUsers.find((u) => u.role === "employee");
  res.json({
    leaves: memoryLeaves,
    leave_balance: activeUser?.leave_balance ?? 0,
    quotas: activeUser?.quotas ?? employeeUser?.quotas ?? {},
    team_summary: {
      pending: memoryLeaves.filter((l) => l.status === "Pending").length,
      approved: memoryLeaves.filter((l) => l.status === "Approved").length,
      total: memoryLeaves.length
    }
  });
});

app.post("/api/leaves", requireAuth, requireRole("employee"), async (req, res) => {
  const leaveType = String(req.body?.leave_type || "Casual Leave").trim();
  const days = Number(req.body?.days || 0);
  const startDate = String(req.body?.start_date || "2026-12-28").trim();
  const endDate = String(req.body?.end_date || startDate).trim();
  const reason = String(req.body?.reason || "").trim();

  if (!days || days < 1 || !reason) {
    return res.status(400).json({ error: "Valid 'days' (>=1) and 'reason' are required." });
  }

  if (pool) {
    const userRes = await pool.query("SELECT leave_balance FROM users WHERE id = $1", [req.user.id]);
    const balance = userRes.rows[0]?.leave_balance ?? 0;
    if (days > balance) return res.status(400).json({ error: "Insufficient leave balance." });

    const { rows } = await pool.query(
      `INSERT INTO leave_requests (user_id, leave_type, days, reason, status)
       VALUES ($1, $2, $3, $4, 'Pending')
       RETURNING id, user_id, leave_type, days, reason, status, manager_comment`,
      [req.user.id, leaveType, days, reason]
    );
    return res.status(201).json({ ...rows[0], employee_name: req.user.name });
  }

  const emp = memoryUsers.find((u) => u.id === req.user.id);
  const typeQuota = emp?.quotas?.[leaveType] ?? emp?.leave_balance ?? 0;
  if (!emp || days > emp.leave_balance || days > typeQuota) {
    return res.status(400).json({ error: `Insufficient ${leaveType} balance (${typeQuota}d left).` });
  }
  const created = {
    id: Date.now(),
    user_id: req.user.id,
    employee_name: emp.name,
    employee_avatar: emp.avatar,
    leave_type: leaveType,
    start_date: startDate,
    end_date: endDate,
    days,
    reason,
    status: "Pending",
    manager_comment: ""
  };
  memoryLeaves.unshift(created);
  res.status(201).json(created);
});

app.patch("/api/leaves/:id/cancel", requireAuth, requireRole("employee"), async (req, res) => {
  const leaveId = Number(req.params.id);
  if (pool) {
    const { rows } = await pool.query(
      `UPDATE leave_requests SET status = 'Cancelled'
       WHERE id = $1 AND user_id = $2 AND status = 'Pending'
       RETURNING *`,
      [leaveId, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: "Pending leave request not found." });
    return res.json(rows[0]);
  }
  const reqItem = memoryLeaves.find((l) => l.id === leaveId && l.user_id === req.user.id && l.status === "Pending");
  if (!reqItem) return res.status(404).json({ error: "Pending leave request not found." });
  reqItem.status = "Cancelled";
  res.json(reqItem);
});

app.patch("/api/leaves/:id/decision", requireAuth, requireRole("manager"), async (req, res) => {
  const leaveId = Number(req.params.id);
  const decision = req.body?.decision === "Approved" ? "Approved" : "Rejected";
  const comment = String(req.body?.comment || "").trim();

  if (pool) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE", [leaveId]);
      const target = rows[0];
      if (!target || target.status !== "Pending") {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Pending leave request not found." });
      }
      if (decision === "Approved") {
        await client.query("UPDATE users SET leave_balance = GREATEST(0, leave_balance - $1) WHERE id = $2", [target.days, target.user_id]);
      }
      const updated = await client.query(
        "UPDATE leave_requests SET status = $1, manager_comment = $2 WHERE id = $3 RETURNING *",
        [decision, comment, leaveId]
      );
      await client.query("COMMIT");
      return res.json(updated.rows[0]);
    } catch (err) {
      await client.query("ROLLBACK");
      return res.status(500).json({ error: err.message });
    } finally {
      client.release();
    }
  }

  const item = memoryLeaves.find((l) => l.id === leaveId && l.status === "Pending");
  if (!item) return res.status(404).json({ error: "Pending leave request not found." });
  item.status = decision;
  item.manager_comment = comment;
  if (decision === "Approved") {
    const emp = memoryUsers.find((u) => u.id === item.user_id);
    if (emp) {
      emp.leave_balance = Math.max(0, emp.leave_balance - item.days);
      if (emp.quotas && emp.quotas[item.leave_type] !== undefined) {
        emp.quotas[item.leave_type] = Math.max(0, emp.quotas[item.leave_type] - item.days);
      }
    }
  }
  res.json(item);
});

app.listen(PORT, () => {
  console.log(`LeaveFlow API running on http://localhost:${PORT}`);
});
