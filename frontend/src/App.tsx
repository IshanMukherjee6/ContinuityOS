import { useEffect, useState, useSyncExternalStore } from "react";
import { AppShell } from "./components/AppShell";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { intelligenceMode } from "./api/workflow";
import { IdentityContext, useWorkspace } from "./api/workspace";
import { cognito, type Identity } from "./auth/cognito";
import { liveConfig } from "./auth/config";
import type { Demo } from "./mocks/adapter";
import { KnowledgeDebtPanel } from "./features/knowledge-debt";
import { GraduationSimulatorPanel } from "./features/graduation-simulator";
import { DashboardPage } from "./pages/DashboardPage";
import { HandoverDetailPage } from "./pages/HandoverDetailPage";
import { HandoverFormPage } from "./pages/HandoverFormPage";
import { SignInPage } from "./pages/SignInPage";

function DetailRoute({ userId }: { userId: string }) {
  const location = useLocation();
  const { handoverId } = useParams();
  const navigate = useNavigate();
  if (!handoverId) return <Navigate to="/" replace />;
  return (
    <HandoverDetailPage
      key={handoverId}
      handoverId={handoverId}
      currentUserId={userId}
      onBack={() => navigate(["/handovers", "/knowledge-debt", "/simulator"].includes(location.state?.from) ? location.state.from : "/")}
    />
  );
}

export default function App() {
  const { demo } = useWorkspace();
  return demo ? <DemoWorkspace demo={demo} /> : <LiveWorkspace />;
}

function GuestRoutes(props: React.ComponentProps<typeof SignInPage>) {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage {...props} />} />
      <Route path="*" element={<Navigate to="/sign-in" replace />} />
    </Routes>
  );
}

function LiveWorkspace() {
  const state = useSyncExternalStore(cognito.subscribe, cognito.getSnapshot, cognito.getSnapshot);
  useEffect(() => { void cognito.start(); }, []);

  useEffect(() => {
    if (state.status !== "ready") return;
    const check = () => { void cognito.getAccessToken().catch(() => undefined); };
    const timer = window.setTimeout(check, Math.max(1000, state.expiresAt - Date.now() + 1000));
    window.addEventListener("focus", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", check);
    };
  }, [state]);

  if (state.status === "checking" || state.status === "leaving") {
    return <main className="session-state" role="status">
      {state.status === "checking" ? "Checking your session…" : "Signing out…"}
    </main>;
  }
  if (state.status === "failed") return (
    <main className="session-state">
      <p role="alert">{state.message}</p>
      <button onClick={() => { void cognito.start(); }}>Retry</button>
    </main>
  );
  if (state.status === "guest") {
    return <GuestRoutes unavailableReason={liveConfig.error} sessionError={state.message} />;
  }
  return <Workspace key={state.identity.id} identity={state.identity} onSelect={() => void cognito.signOut()} />;
}

function DemoWorkspace({ demo }: { demo: Demo }) {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState(() => demo.current());
  const [error, setError] = useState("");

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === demo.sessionKey) {
        setIdentity(demo.current());
        setError("");
        navigate("/", { replace: true });
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [demo, navigate]);

  function selectIdentity(id: string | null) {
    try {
      demo.select(id);
      setIdentity(demo.current());
      setError("");
      navigate(id ? "/" : "/sign-in", { replace: true });
    } catch {
      setError("Could not change identity. Check browser storage permissions.");
    }
  }

  if (!identity) return <GuestRoutes onSelectIdentity={selectIdentity} sessionError={error} />;
  return <Workspace key={identity.id} identity={identity} onSelect={selectIdentity} sessionError={error} />;
}

interface WorkspaceProps {
  identity: Identity;
  onSelect: (id: string | null) => void;
  sessionError?: string;
}

// Unmount all private page state when the session ends or the identity changes.
function Workspace({ identity, onSelect, sessionError }: WorkspaceProps) {
  const { demo } = useWorkspace();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const { intelligence } = useWorkspace();
  const featureProps = {
    ...intelligenceMode(!!demo),
    onSelectHandover: (id: string) => navigate("/handovers/" + encodeURIComponent(id), { state: { from: pathname } }),
    onCreateHandoverForRequirement: (departmentId: string, requirementId: string) =>
      navigate("/handovers/new", { state: { from: pathname, departmentId, requirementId } }),
  };
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);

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

  const list = (overview: boolean) => (
    <DashboardPage
      key={revision + pathname}
      overview={overview}
      onCreateNew={() => navigate("/handovers/new", { state: { from: pathname } })}
      onSelectHandover={id => navigate("/handovers/" + encodeURIComponent(id), { state: { from: pathname } })}
    />
  );

  return (
    <IdentityContext.Provider value={identity}>
      <AppShell onSelect={onSelect} onReset={reset}>
        {(error || sessionError) && <p role="alert">{error || sessionError}</p>}
        {message && <div className="success" role="status">{message}</div>}
        <Routes>
          <Route path="/" element={list(true)} />
          <Route path="/handovers" element={list(false)} />
          <Route path="/knowledge-debt" element={<main>
            <KnowledgeDebtPanel {...featureProps} fetchReadiness={intelligence.fetchReadiness}
              fetchRequirements={intelligence.fetchRequirements} />
          </main>} />
          <Route path="/simulator" element={<main>
            <GraduationSimulatorPanel {...featureProps} fetchContext={intelligence.fetchContext}
              runSimulation={intelligence.runSimulation} />
          </main>} />
          <Route path="/handovers/new" element={
            <HandoverFormPage
              requirementId={state?.requirementId} departmentId={state?.departmentId}
              onCancel={() => navigate(["/knowledge-debt", "/simulator"].includes(state?.from) ? state.from : "/handovers")}
              onSaved={h => {
                setMessage(h.status === "Shared" ? "Handover shared." : "Draft saved.");
                navigate("/handovers/" + encodeURIComponent(h.handover_id), {
                  replace: true, state: { from: "/handovers" },
                });
              }}
            />
          } />
          <Route path="/handovers/:handoverId" element={
            <DetailRoute userId={identity.id} />
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </IdentityContext.Provider>
  );
}
