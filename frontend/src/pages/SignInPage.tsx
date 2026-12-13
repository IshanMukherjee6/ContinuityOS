import React, { useState } from "react";
import { signInWithCognito } from "../auth/cognito";
import { useWorkspace } from "../api/workspace";

interface SignInPageProps {
  onSelectIdentity?: (id: string) => void;
  unavailableReason?: string;
  onSignedIn: () => void;
}

export const SignInPage: React.FC<SignInPageProps> = ({ onSignedIn, unavailableReason, onSelectIdentity }) => {
  const { demo } = useWorkspace();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unavailableReason) return;
    setError(null);
    setLoading(true);
    try {
      await signInWithCognito(email.trim(), password);
      onSignedIn();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  if (demo && onSelectIdentity) return (
    <main className="signin-page demo-login">
      <p className="eyebrow">{demo.organisation}</p>
      <h1>Choose a demo identity</h1>
      <p>Explore handovers as a fictional member. Data stays in this browser. No password is needed.</p>
      {demo.members.map(m => (
        <button key={m.id} onClick={() => onSelectIdentity(m.id)}>
          <span className="avatar">{m.name.split(" ").map(word => word[0]).join("")}</span>
          <span>{m.name}<small>{m.role}</small></span>
          <span aria-hidden="true">→</span>
        </button>
      ))}
    </main>
  );

  return (
    <main className="signin-page">
      <h1>Sign in</h1>
      <p>{unavailableReason || "Sign in to prepare, share, or acknowledge handovers."}</p>
      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            disabled={!!unavailableReason}
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            disabled={!!unavailableReason}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={loading || !!unavailableReason}>
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
};
