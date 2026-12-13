import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { DashboardPage } from "./pages/DashboardPage";
import { HandoverDetailPage } from "./pages/HandoverDetailPage";
import { HandoverFormPage } from "./pages/HandoverFormPage";
import { SignInPage } from "./pages/SignInPage";

// The current Cognito helper is a placeholder. Neither a configured URL
// nor a localStorage entry establishes an authenticated session.
const unavailableReason = import.meta.env.VITE_API_BASE_URL?.trim()
  ? "Cognito sign-in is pending. Live handovers are unavailable."
  : "The API URL is missing and Cognito sign-in is pending.";

function DetailRoute() {
  const { handoverId } = useParams();
  const navigate = useNavigate();
  if (!handoverId) return <Navigate to="/" replace />;
  return (
    <HandoverDetailPage
      key={handoverId}
      handoverId={handoverId}
      currentUserId=""
      unavailableReason={unavailableReason}
      onBack={() => navigate("/")}
    />
  );
}

export default function App() {
  const navigate = useNavigate();
  const showDashboard = () => navigate("/");
  const showDetail = (id: string) => navigate("/handovers/" + encodeURIComponent(id));

  return (
    <>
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
          <span className="connection">Offline</span>
          <Link className="signin-link" to="/sign-in">Sign in</Link>
        </nav>
      </header>
      <div className="workspace">
        <Routes>
          <Route path="/" element={
            <DashboardPage
              unavailableReason={unavailableReason}
              onCreateNew={() => navigate("/handovers/new")}
              onSelectHandover={showDetail}
            />
          } />
          <Route path="/sign-in" element={
            <SignInPage unavailableReason={unavailableReason} onSignedIn={showDashboard} />
          } />
          <Route path="/handovers/new" element={
            <HandoverFormPage
              unavailableReason={unavailableReason}
              onCancel={showDashboard}
              onSaved={(handover) => showDetail(handover.handover_id)}
            />
          } />
          <Route path="/handovers/:handoverId" element={<DetailRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </>
  );
}
