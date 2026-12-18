import React, { useEffect, useState } from "react";

export default function App() {
  const [role, setRole] = useState("employee");
  const [token, setToken] = useState("");
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(12);
  const [leaves, setLeaves] = useState([]);
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState("");
  const [commentById, setCommentById] = useState({});
  const [error, setError] = useState("");

  async function loginAs(selectedRole) {
    try {
      setError("");
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: selectedRole })
      });
      const data = await res.json();
      setRole(selectedRole);
      setToken(data.token);
      setUser(data.user);
      await fetchLeaves(data.token);
    } catch {
      setError("Could not reach LeaveFlow Express API on port 5001.");
    }
  }

  async function fetchLeaves(authToken = token) {
    if (!authToken) return;
    const res = await fetch("/api/leaves", {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (res.ok) {
      const data = await res.json();
      setLeaves(data.leaves || []);
      setBalance(data.leave_balance ?? 0);
    }
  }

  useEffect(() => {
    loginAs("employee");
  }, []);

  async function handleSubmitLeave(e) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/leaves", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ leave_type: leaveType, days: Number(days), reason })
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to submit leave request");
      return;
    }
    setReason("");
    setDays(1);
    await fetchLeaves();
  }

  async function handleCancel(id) {
    await fetch(`/api/leaves/${id}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` }
    });
    await fetchLeaves();
  }

  async function handleDecision(id, decision) {
    await fetch(`/api/leaves/${id}/decision`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ decision, comment: commentById[id] || `${decision} by manager` })
    });
    await fetchLeaves();
  }

  return (
    <div className="container">
      <header className="topbar">
        <div>
          <span className="eyebrow">React · Node.js · Express · PostgreSQL</span>
          <h1>LeaveFlow</h1>
        </div>
        <div className="role-switch">
          <button
            type="button"
            className={role === "employee" ? "active" : ""}
            onClick={() => loginAs("employee")}
          >
            Employee View
          </button>
          <button
            type="button"
            className={role === "manager" ? "active" : ""}
            onClick={() => loginAs("manager")}
          >
            Manager View
          </button>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><small>Signed In As</small><strong>{user ? `${user.name} (${user.role})` : "Loading..."}</strong></div>
        <div className="stat"><small>Available Leave Balance</small><strong>{balance} Days</strong></div>
      </div>

      {error && <div className="alert">{error}</div>}

      {role === "employee" && (
        <form className="panel form-grid" onSubmit={handleSubmitLeave}>
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
            <option value="Casual Leave">Casual Leave</option>
            <option value="Sick Leave">Sick Leave</option>
            <option value="Earned Leave">Earned Leave</option>
          </select>
          <input type="number" min="1" max="10" value={days} onChange={(e) => setDays(e.target.value)} />
          <input
            placeholder="Reason for leave..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary">Submit Request</button>
        </form>
      )}

      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Type</th>
              <th>Days</th>
              <th>Reason &amp; Comment</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {leaves.map((item) => (
              <tr key={item.id}>
                <td>{item.employee_name}</td>
                <td>{item.leave_type}</td>
                <td>{item.days}d</td>
                <td>
                  <div>{item.reason}</div>
                  {item.manager_comment && <small className="comment">Manager: {item.manager_comment}</small>}
                </td>
                <td><span className={`badge ${item.status.toLowerCase()}`}>{item.status}</span></td>
                <td>
                  {role === "employee" && item.status === "Pending" && (
                    <button type="button" onClick={() => handleCancel(item.id)}>Cancel</button>
                  )}
                  {role === "manager" && item.status === "Pending" && (
                    <div className="mgr-actions">
                      <input
                        placeholder="Comment..."
                        value={commentById[item.id] || ""}
                        onChange={(e) => setCommentById((p) => ({ ...p, [item.id]: e.target.value }))}
                      />
                      <button type="button" className="btn-primary" onClick={() => handleDecision(item.id, "Approved")}>Approve</button>
                      <button type="button" className="danger" onClick={() => handleDecision(item.id, "Rejected")}>Reject</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
