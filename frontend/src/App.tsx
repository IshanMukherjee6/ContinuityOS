import { useEffect, useState } from "react";
import { AppShell } from "./components/AppShell";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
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
  const location = useLocation();
  const { handoverId } = useParams();
  const navigate = useNavigate();
  if (!handoverId) return <Navigate to="/" replace />;
  return (
    <HandoverDetailPage
      key={handoverId}
      handoverId={handoverId}
      currentUserId={userId}
      unavailableReason={unavailableReason}
      onBack={() => navigate(location.state?.from === "/handovers" ? "/handovers" : "/")}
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
  const { pathname } = useLocation();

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

  if ((demo && !identity) || (!demo && pathname === "/sign-in")) {
    return <Routes>
      <Route path="/sign-in" element={
        <SignInPage unavailableReason={unavailableReason} onSignedIn={showDashboard}
          onSelectIdentity={selectIdentity} sessionError={error} />
      } />
      <Route path="*" element={<Navigate to="/sign-in" replace />} />
    </Routes>;
  }

  const list = (overview: boolean) => (
    <DashboardPage
      key={revision + pathname}
      overview={overview}
      unavailableReason={unavailableReason}
      onCreateNew={() => navigate("/handovers/new", { state: { from: pathname } })}
      onSelectHandover={id => navigate("/handovers/" + encodeURIComponent(id), { state: { from: pathname } })}
    />
  );

  return (
    <AppShell identity={identity} onSelect={selectIdentity} onReset={reset}>
      {error && <p role="alert">{error}</p>}
      {message && <div className="success" role="status">{message}</div>}
      <Routes key={identity?.id}>
        <Route path="/" element={list(true)} />
        <Route path="/handovers" element={list(false)} />
        <Route path="/handovers/new" element={
          <HandoverFormPage
            unavailableReason={unavailableReason}
            onCancel={() => navigate("/handovers")}
            onSaved={h => {
              setMessage(h.status === "Shared" ? "Handover shared." : "Draft saved.");
              navigate("/handovers/" + encodeURIComponent(h.handover_id), {
                replace: true, state: { from: "/handovers" },
              });
            }}
          />
        } />
        <Route path="/handovers/:handoverId" element={
          <DetailRoute userId={identity?.id ?? ""} unavailableReason={unavailableReason} />
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
