import React, { useEffect, useMemo, useState } from "react";

const COMMENT_PRESETS = [
  "Approved — enjoy your time off",
  "Approved — handoff noted",
  "Reschedule due to release window"
];

export default function App() {
  const [role, setRole] = useState("employee");
  const [token, setToken] = useState("");
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(12);
  const [quotas, setQuotas] = useState({ "Casual Leave": 5, "Sick Leave": 4, "Earned Leave": 3 });
  const [leaves, setLeaves] = useState([]);
  const [statusTab, setStatusTab] = useState("All");
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [startDate, setStartDate] = useState("2026-12-28");
  const [endDate, setEndDate] = useState("2026-12-29");
  const [reason, setReason] = useState("");
  const [commentById, setCommentById] = useState({});
  const [error, setError] = useState("");

  const computedDays = useMemo(() => {
    if (!startDate || !endDate) return 1;
    const s = new Date(startDate);
    const e = new Date(endDate);
    const diff = Math.round((e - s) / 86400000) + 1;
    return diff > 0 ? diff : 1;
  }, [startDate, endDate]);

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
      if (data.quotas) setQuotas(data.quotas);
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
      body: JSON.stringify({
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        days: computedDays,
        reason
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to submit leave request");
      return;
    }
    setReason("");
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

  const visibleLeaves = useMemo(
    () => (statusTab === "All" ? leaves : leaves.filter((l) => l.status === statusTab)),
    [leaves, statusTab]
  );

  const pendingCount = leaves.filter((l) => l.status === "Pending").length;
  const approvedCount = leaves.filter((l) => l.status === "Approved").length;

  return (
    <div className="lf-shell">
      <header className="lf-nav">
        <div className="lf-brand">
          <div className="lf-logo">LF</div>
          <div>
            <strong>LeaveFlow</strong>
            <span>People &amp; Time-Off Portal</span>
          </div>
        </div>

        <div className="lf-role-pills">
          <button
            type="button"
            className={role === "employee" ? "active" : ""}
            onClick={() => loginAs("employee")}
          >
            Employee Portal
          </button>
          <button
            type="button"
            className={role === "manager" ? "active" : ""}
            onClick={() => loginAs("manager")}
          >
            Manager Console
          </button>
        </div>
      </header>

      <main className="lf-main">
        {/* Hero Workspace Banner */}
        <section className="lf-hero">
          <img className="lf-hero-bg" src="/images/hr-banner.jpg" alt="Team workspace illustration" />
          <div className="lf-hero-overlay">
            <div className="lf-user-chip">
              <img
                src={user?.avatar || (role === "manager" ? "/images/avatar-priya.jpg" : "/images/avatar-hari.jpg")}
                alt={user?.name || "User avatar"}
              />
              <div>
                <span className="lf-eyebrow">{role === "manager" ? "Manager Approval Workspace" : "Employee Self-Service"}</span>
                <h1>{user ? `Welcome back, ${user.name}` : "Loading workspace..."}</h1>
                <p>{user?.title || "Product Engineering"} · {user?.department || "Engineering"}</p>
              </div>
            </div>

            <div className="lf-hero-kpis">
              <div className="kpi-pill">
                <small>Balance</small>
                <strong>{balance} Days</strong>
              </div>
              <div className="kpi-pill">
                <small>Pending</small>
                <strong>{pendingCount}</strong>
              </div>
              <div className="kpi-pill">
                <small>Approved</small>
                <strong>{approvedCount}</strong>
              </div>
            </div>
          </div>
        </section>

        {error && <div className="lf-alert">{error}</div>}

        <div className="lf-layout">
          {/* Left Column: Quotas + Apply Form / Manager Summary */}
          <aside className="lf-sidebar">
            <div className="lf-card">
              <h3>Leave Balance Breakdown</h3>
              <div className="quota-list">
                {Object.entries(quotas).map(([type, left]) => {
                  const max = type === "Casual Leave" ? 6 : 6;
                  const pct = Math.min(100, Math.round((left / max) * 100));
                  return (
                    <div className="quota-item" key={type}>
                      <div className="quota-row">
                        <span>{type}</span>
                        <strong>{left}d left</strong>
                      </div>
                      <div className="quota-bar">
                        <div className="quota-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {role === "employee" ? (
              <form className="lf-card lf-form" onSubmit={handleSubmitLeave}>
                <h3>Request Time Off</h3>
                <label>
                  <span>Leave Category</span>
                  <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Earned Leave">Earned Leave</option>
                  </select>
                </label>

                <div className="date-grid">
                  <label>
                    <span>From</span>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                  </label>
                  <label>
                    <span>To</span>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
                  </label>
                </div>

                <div className="days-pill">Calculated Duration: <strong>{computedDays} {computedDays === 1 ? "day" : "days"}</strong></div>

                <label>
                  <span>Reason</span>
                  <textarea
                    rows="3"
                    placeholder="Briefly describe your leave reason..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                  />
                </label>

                <button type="submit" className="lf-btn-primary">Submit Leave Request</button>
              </form>
            ) : (
              <div className="lf-card">
                <h3>Manager Review Guide</h3>
                <p className="lf-muted">
                  Approving a request automatically deducts days from the employee’s category quota in PostgreSQL.
                </p>
                <div className="lf-team-strip">
                  <img src="/images/avatar-hari.jpg" alt="Hari Ram" />
                  <div>
                    <strong>Hari Ram</strong>
                    <span>Fullstack Developer · {pendingCount} pending</span>
                  </div>
                </div>
              </div>
            )}
          </aside>

          {/* Right Column: Requests Feed */}
          <section className="lf-content">
            <div className="lf-card">
              <div className="lf-feed-head">
                <h3>Time-Off Requests</h3>
                <div className="lf-tabs">
                  {["All", "Pending", "Approved", "Rejected", "Cancelled"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={statusTab === st ? "active" : ""}
                      onClick={() => setStatusTab(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lf-feed">
                {visibleLeaves.map((item) => (
                  <article className="lf-request-card" key={item.id}>
                    <div className="lf-req-top">
                      <div className="lf-req-user">
                        <img src={item.employee_avatar || "/images/avatar-hari.jpg"} alt={item.employee_name} />
                        <div>
                          <strong>{item.employee_name}</strong>
                          <span>
                            {item.leave_type} · {item.days} {item.days === 1 ? "day" : "days"}
                            {item.start_date ? ` (${item.start_date} → ${item.end_date || item.start_date})` : ""}
                          </span>
                        </div>
                      </div>
                      <span className={`lf-status ${item.status.toLowerCase()}`}>{item.status}</span>
                    </div>

                    <p className="lf-reason">{item.reason}</p>
                    {item.manager_comment && (
                      <div className="lf-comment">
                        <strong>Manager note:</strong> {item.manager_comment}
                      </div>
                    )}

                    {role === "employee" && item.status === "Pending" && (
                      <div className="lf-req-actions">
                        <button type="button" className="lf-btn-ghost" onClick={() => handleCancel(item.id)}>
                          Cancel Request
                        </button>
                      </div>
                    )}

                    {role === "manager" && item.status === "Pending" && (
                      <div className="lf-mgr-box">
                        <div className="preset-row">
                          {COMMENT_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              className="preset-btn"
                              onClick={() => setCommentById((p) => ({ ...p, [item.id]: preset }))}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="lf-mgr-controls">
                          <input
                            placeholder="Write approval/rejection comment..."
                            value={commentById[item.id] || ""}
                            onChange={(e) => setCommentById((p) => ({ ...p, [item.id]: e.target.value }))}
                          />
                          <button type="button" className="lf-btn-approve" onClick={() => handleDecision(item.id, "Approved")}>
                            Approve
                          </button>
                          <button type="button" className="lf-btn-reject" onClick={() => handleDecision(item.id, "Rejected")}>
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
