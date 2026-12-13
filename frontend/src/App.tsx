import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useWorkspace } from "./api/workspace";
import { DashboardPage } from "./pages/DashboardPage";
import { HandoverDetailPage } from "./pages/HandoverDetailPage";
import { HandoverFormPage } from "./pages/HandoverFormPage";
import { SignInPage } from "./pages/SignInPage";

// The current Cognito helper is a placeholder. Neither a configured URL
// nor a localStorage entry establishes an authenticated session.
const liveUnavailable = import.meta.env.VITE_API_BASE_URL?.trim()
  ? "Cognito sign-in is pending. Live handovers are unavailable."
  : "The API URL is missing and Cognito sign-in is pending.";

function DetailRoute({ userId, unavailableReason }: { userId: string; unavailableReason?: string }) {
  const { handoverId } = useParams();
  const navigate = useNavigate();
  if (!handoverId) return <Navigate to="/" replace />;
  return (
    <HandoverDetailPage
      key={handoverId}
      handoverId={handoverId}
      currentUserId={userId}
      unavailableReason={unavailableReason}
      onBack={() => navigate("/")}
    />
  );
}

export default function App() {
  const navigate = useNavigate();
  const { demo } = useWorkspace();
  const [identity, setIdentity] = useState(() => demo?.current());
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const unavailableReason = demo ? undefined : liveUnavailable;
  const signedOut = demo && !identity;

  useEffect(() => {
    if (!demo) return;
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === demo?.sessionKey) {
        setIdentity(demo?.current());
        setMessage("");
        navigate("/", { replace: true });
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [demo, navigate]);

  function selectIdentity(id: string | null) {
    if (!demo) return;
    try {
      demo.select(id);
      setIdentity(demo.current());
      setError("");
      setMessage("");
      navigate(id ? "/" : "/sign-in", { replace: true });
    } catch {
      setError("Could not change identity. Check browser storage permissions.");
    }
  }

  function reset() {
    if (!demo || !window.confirm("Replace all local handovers and unsaved edits with the six original examples?")) return;
    try {
      demo.reset();
      setRevision(n => n + 1);
      setError("");
      setMessage("Demo data restored.");
      navigate("/", { replace: true });
    } catch {
      setError("Could not reset local handovers. Check browser storage permissions.");
    }
  }

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const showDashboard = () => navigate("/");
  const showDetail = (id: string) => navigate("/handovers/" + encodeURIComponent(id));

  return (
    <>
      {demo && <div className="demo-banner">Local Development Mode — Fictional Data</div>}
      <header className="topbar">
        <nav aria-label="Main">
          <Link className="brand" to="/">
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="currentColor" />
              <path d="M25 11a10 10 0 1 0 0 14M25 17a5.5 5.5 0 1 0-2 5"
                stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" />
            </svg>
            ContinuityOS
          </Link>
          {demo ? identity && (
            <div className="demo-controls">
              <select aria-label="Switch demo identity" value={identity.id} onChange={e => selectIdentity(e.target.value)}>
                {demo.members.map(m => <option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}
              </select>
              <button className="quiet" onClick={reset}>Reset demo data</button>
              <button className="quiet" onClick={() => selectIdentity(null)}>Sign out</button>
            </div>
          ) : <>
            <span className="connection">Offline</span>
            <Link className="signin-link" to="/sign-in">Sign in</Link>
          </>}
        </nav>
      </header>
      <div className="workspace">
        {error && <p role="alert">{error}</p>}
        {message && <div className="success" role="status">{message}</div>}
        {signedOut ? (
          <Routes>
            <Route path="/sign-in" element={<SignInPage onSignedIn={showDashboard} onSelectIdentity={selectIdentity} />} />
            <Route path="*" element={<Navigate to="/sign-in" replace />} />
          </Routes>
        ) : (
        <Routes key={identity?.id}>
          <Route path="/" element={
            <DashboardPage
              key={revision}
              unavailableReason={unavailableReason}
              onCreateNew={() => navigate("/handovers/new")}
              onSelectHandover={showDetail}
            />
          } />
          <Route path="/sign-in" element={
            demo ? <Navigate to="/" replace /> :
              <SignInPage unavailableReason={unavailableReason} onSignedIn={showDashboard} />
          } />
          <Route path="/handovers/new" element={
            <HandoverFormPage
              unavailableReason={unavailableReason}
              onCancel={showDashboard}
              onSaved={(h) => {
                setMessage(h.status === "Shared" ? "Handover shared." : "Draft saved.");
                navigate("/handovers/" + encodeURIComponent(h.handover_id), { replace: true });
              }}
            />
          } />
          <Route path="/handovers/:handoverId" element={
            <DetailRoute userId={identity?.id ?? ""} unavailableReason={unavailableReason} />
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>)}
      </div>
    </>
  );
}
