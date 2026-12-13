import React, { useState } from "react";
import { cognito } from "../auth/cognito";
import { useWorkspace } from "../api/workspace";

import { Avatar, Brand, DemoBanner, Icon } from "../components/Elements";

function TransferIllustration() {
  return (
    <svg className="transfer-art" viewBox="0 0 480 290" fill="none" aria-hidden="true">
      <defs>
        <pattern id="points" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="6" cy="6" r="1" fill="#385181" />
        </pattern>
        <path id="sheet" d="M122 96 Q112 90 122 84L222 27Q240 17 258 27L358 84Q368 90 358 96L258 153Q240 163 222 153Z" />
      </defs>
      <rect width="480" height="290" fill="url(#points)" />
      <g stroke="#527ad4" strokeWidth="1.5">
        <path d="M240 160 62 58m178 102L418 58M240 140 62 242m178-102 178 102M172 151H46m262 0h126" strokeDasharray="5 5" />
        {[[62,58],[418,58],[62,242],[418,242],[46,151],[434,151]].map(([x,y],i) =>
          <g key={i}><circle cx={x} cy={y} r="11" fill="#142957"/><circle cx={x} cy={y} r="4" fill="#9ecaff" /></g>)}
      </g>
      <use href="#sheet" y="116" fill="#142955" stroke="#3962bc" strokeDasharray="5 4" />
      <use href="#sheet" y="82" fill="#1e45ab" stroke="#578cff" strokeWidth="2" />
      <use href="#sheet" y="76" fill="#2452cf" stroke="#6897ff" strokeWidth="2" />
      <use href="#sheet" y="44" fill="#3c72ee" stroke="#81aaff" strokeWidth="2" />
      <use href="#sheet" y="38" fill="#528cff" stroke="#b2ceff" strokeWidth="2" />
      <use href="#sheet" y="6" fill="#adcbff" />
      <use href="#sheet" fill="#f3f7ff" />
      <g strokeLinecap="round" strokeWidth="7">
        <path d="m180 83 58-33" stroke="#2563eb"/>
        <path d="m202 94 69-39m-47 52 69-39m-47 52 36-20" stroke="#bfd4fe"/>
      </g>
      <circle cx="331" cy="114" r="28" fill="#2563eb" stroke="#fff" strokeWidth="4"/>
      <path d="m319 114 8 8 16-17" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

interface SignInPageProps {
  sessionError?: string;
  onSelectIdentity?: (id: string) => void;
  unavailableReason?: string;
}

export const SignInPage: React.FC<SignInPageProps> = ({ unavailableReason, onSelectIdentity, sessionError }) => {
  const { demo } = useWorkspace();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo || unavailableReason || loading) return;
    if (newPassword && password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const next = await cognito.authenticate(newPassword ? { newPassword: password } : { email, password });
      setNewPassword(next === "new-password");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setPassword("");
      setConfirmation("");
      setLoading(false);
    }
  };


  return (
    <main className="signin">
      <div className="story">
        <Brand />
        <div>
          <p>People graduate.<br /><span>Knowledge shouldn't.</span></p>
          <TransferIllustration />
        </div>
        <small>Handover Vault</small>
      </div>
      <div className="login-area">
        <section>
          {demo && <DemoBanner />}
          {demo && onSelectIdentity ? <>
            <h1>Choose your identity</h1>
            <p className="login-org"><Icon name="team" />{demo.organisation}</p>
            {sessionError && <p role="alert">{sessionError}</p>}
            <div className="identities">
              {demo.members.map(m => (
                <button key={m.id} onClick={() => onSelectIdentity(m.id)}>
                  <Avatar name={m.name} />
                  <span>{m.name}<small>{m.role}</small></span>
                  <Icon name="chevron" />
                </button>
              ))}
            </div>
            <p className="login-note"><Icon name="local" size={17} />Demo handovers stay in this browser. No password required.</p>
          </> : <>
            <h1>{newPassword ? "Choose a new password" : "Sign in"}</h1>
            <p className={unavailableReason ? "notice" : ""}>
              {unavailableReason || (newPassword
                ? "Replace your temporary password to finish signing in."
                : "Access your handovers with your Cognito account.")}
            </p>
            {sessionError && !newPassword && !error && <p role="alert">{sessionError}</p>}
            <form onSubmit={handleSubmit}>
              <label>Email
                <input type="email" disabled={loading || newPassword || !!unavailableReason} autoComplete="username"
                  value={email} onChange={e => setEmail(e.target.value)} required />
              </label>
              <label>{newPassword ? "New password" : "Password"}
                <input key={String(newPassword)} type="password" disabled={loading || !!unavailableReason}
                  autoComplete={newPassword ? "new-password" : "current-password"}
                  value={password} onChange={e => setPassword(e.target.value)} required />
              </label>
              {newPassword && <label>Confirm new password
                <input type="password" disabled={loading} autoComplete="new-password"
                  value={confirmation} onChange={e => setConfirmation(e.target.value)} required />
              </label>}
              {error && <p role="alert">{error}</p>}
              <button type="submit" disabled={loading || !!unavailableReason}>
                {loading ? "Signing in…" : newPassword ? "Update password and sign in" : "Sign in"}
              </button>
              {newPassword && <button type="button" className="quiet" disabled={loading} onClick={() => {
                setNewPassword(false);
                setPassword("");
                setConfirmation("");
                setError(null);
              }}>Back to sign in</button>}
            </form>
          </>}
        </section>
      </div>
    </main>
  );
};
