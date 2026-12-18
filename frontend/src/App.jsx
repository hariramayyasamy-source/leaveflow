import React, { useEffect, useMemo, useState } from "react";

const COMMENT_PRESETS = [
  "Approved — enjoy your time off",
  "Approved — handoff noted",
  "Reschedule due to release window"
];

const FALLBACK_USERS = {
  employee: {
    id: 1,
    name: "Hari Ram",
    title: "Fullstack Developer",
    department: "Product Engineering",
    role: "employee",
    avatar: "./images/avatar-hari.jpg",
    leave_balance: 12,
    quotas: { "Casual Leave": 5, "Sick Leave": 4, "Earned Leave": 3 }
  },
  manager: {
    id: 2,
    name: "Priya M.",
    title: "Engineering Manager",
    department: "Product Engineering",
    role: "manager",
    avatar: "./images/avatar-priya.jpg",
    leave_balance: 18,
    quotas: { "Casual Leave": 6, "Sick Leave": 6, "Earned Leave": 6 }
  }
};

const FALLBACK_LEAVES = [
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

export default function App() {
  const [role, setRole] = useState("employee");
  const [standalone, setStandalone] = useState(false);
  const [token, setToken] = useState("");
  const [user, setUser] = useState(FALLBACK_USERS.employee);
  const [empQuotas, setEmpQuotas] = useState({ ...FALLBACK_USERS.employee.quotas });
  const [empBalance, setEmpBalance] = useState(12);
  const [leaves, setLeaves] = useState(FALLBACK_LEAVES);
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
      const isJson = res.headers.get("content-type")?.includes("application/json");
      if (!res.ok || !isJson) throw new Error("No live API");
      const data = await res.json();
      setRole(selectedRole);
      setToken(data.token);
      setUser(data.user);
      setStandalone(false);
      await fetchLeaves(data.token, selectedRole);
    } catch {
      setStandalone(true);
      setRole(selectedRole);
      setUser(FALLBACK_USERS[selectedRole]);
    }
  }

  async function fetchLeaves(authToken = token, activeRole = role) {
    if (!authToken) return;
    const res = await fetch("/api/leaves", {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (res.ok) {
      const data = await res.json();
      setLeaves(data.leaves || []);
      if (activeRole === "employee") {
        setEmpBalance(data.leave_balance ?? 12);
        if (data.quotas) setEmpQuotas(data.quotas);
      }
    }
  }

  useEffect(() => {
    loginAs("employee");
  }, []);

  async function handleSubmitLeave(e) {
    e.preventDefault();
    setError("");
    if (!standalone) {
      try {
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
        return;
      } catch {
        setStandalone(true);
      }
    }

    const left = empQuotas[leaveType] ?? empBalance;
    if (computedDays > empBalance || computedDays > left) {
      setError(`Insufficient ${leaveType} balance (${left}d left).`);
      return;
    }
    setLeaves((prev) => [
      {
        id: Date.now(),
        user_id: 1,
        employee_name: "Hari Ram",
        employee_avatar: "./images/avatar-hari.jpg",
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        days: computedDays,
        reason: reason.trim(),
        status: "Pending",
        manager_comment: ""
      },
      ...prev
    ]);
    setReason("");
  }

  async function handleCancel(id) {
    if (!standalone) {
      try {
        const res = await fetch(`/api/leaves/${id}/cancel`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          await fetchLeaves();
          return;
        }
      } catch {
        setStandalone(true);
      }
    }
    setLeaves((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Cancelled" } : l)));
  }

  async function handleDecision(id, decision) {
    const comment = commentById[id] || `${decision} by manager`;
    if (!standalone) {
      try {
        const res = await fetch(`/api/leaves/${id}/decision`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ decision, comment })
        });
        if (res.ok) {
          await fetchLeaves();
          return;
        }
      } catch {
        setStandalone(true);
      }
    }
    setLeaves((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (decision === "Approved" && l.status === "Pending") {
          setEmpBalance((b) => Math.max(0, b - l.days));
          setEmpQuotas((q) => ({
            ...q,
            [l.leave_type]: Math.max(0, (q[l.leave_type] ?? 0) - l.days)
          }));
        }
        return { ...l, status: decision, manager_comment: comment };
      })
    );
  }

  const visibleLeaves = useMemo(
    () => (statusTab === "All" ? leaves : leaves.filter((l) => l.status === statusTab)),
    [leaves, statusTab]
  );

  const displayBalance = role === "manager" ? 18 : empBalance;
  const displayQuotas = role === "manager" ? FALLBACK_USERS.manager.quotas : empQuotas;
  const pendingCount = leaves.filter((l) => l.status === "Pending").length;
  const approvedCount = leaves.filter((l) => l.status === "Approved").length;

  return (
    <div className="lf-shell">
      <header className="lf-nav">
        <div className="lf-brand">
          <div className="lf-logo">LF</div>
          <div>
            <strong>LeaveFlow</strong>
            <span>People &amp; Time-Off Portal{standalone ? " · Live Demo" : ""}</span>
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
        <section className="lf-hero">
          <img className="lf-hero-bg" src="./images/hr-banner.jpg" alt="Team workspace illustration" />
          <div className="lf-hero-overlay">
            <div className="lf-user-chip">
              <img
                src={user?.avatar || (role === "manager" ? "./images/avatar-priya.jpg" : "./images/avatar-hari.jpg")}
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
                <strong>{displayBalance} Days</strong>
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
          <aside className="lf-sidebar">
            <div className="lf-card">
              <h3>Leave Balance Breakdown</h3>
              <div className="quota-list">
                {Object.entries(displayQuotas).map(([type, left]) => {
                  const pct = Math.min(100, Math.round((left / 6) * 100));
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
                  <img src="./images/avatar-hari.jpg" alt="Hari Ram" />
                  <div>
                    <strong>Hari Ram</strong>
                    <span>Fullstack Developer · {pendingCount} pending</span>
                  </div>
                </div>
              </div>
            )}
          </aside>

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
                        <img src={item.employee_avatar || "./images/avatar-hari.jpg"} alt={item.employee_name} />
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
