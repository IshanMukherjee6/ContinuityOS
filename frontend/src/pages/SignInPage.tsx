import React, { useState } from "react";
import { signInWithCognito } from "../auth/cognito";

interface SignInPageProps {
  unavailableReason?: string;
  onSignedIn: () => void;
}

export const SignInPage: React.FC<SignInPageProps> = ({ onSignedIn, unavailableReason }) => {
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
