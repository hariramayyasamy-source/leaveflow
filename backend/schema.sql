-- LeaveFlow PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    role VARCHAR(24) NOT NULL CHECK (role IN ('employee', 'manager')),
    leave_balance INTEGER NOT NULL DEFAULT 12
);

CREATE TABLE IF NOT EXISTS leave_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    leave_type VARCHAR(40) NOT NULL,
    days INTEGER NOT NULL CHECK (days > 0),
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
    manager_comment TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_user ON leave_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests (status);

INSERT INTO users (name, email, role, leave_balance)
VALUES
    ('Hari Ram', 'hari@leaveflow.dev', 'employee', 12),
    ('Priya M.', 'manager@leaveflow.dev', 'manager', 18)
ON CONFLICT (email) DO NOTHING;
