import { liveConfig, type LiveConfig } from "./config.ts";
import type { configureAuth } from "./amplify";

type Sdk = ReturnType<typeof configureAuth>;
export interface Identity { id: string; name: string; role?: string }
export type AuthState =
  | { status: "checking" }
  | { status: "leaving" }
  | { status: "failed"; message: string; retrySignOut?: boolean }
  | { status: "guest"; message?: string }
  | { status: "ready"; identity: Identity; expiresAt: number };

const expired = "Your session has expired. Please sign in again.";
const unavailable = "Unable to check your session. Check your connection and retry.";
class InvalidSession extends Error {}

function isInvalidSession(error: unknown) {
  return error instanceof InvalidSession || (error instanceof Error && [
    "NotAuthorizedException", "TokenRevokedException", "UserNotFoundException",
    "UserNotConfirmedException", "PasswordResetRequiredException", "RefreshTokenReuseException",
  ].includes(error.name));
}

function signInMessage(error: unknown) {
  switch (error instanceof Error ? error.name : "") {
    case "NotAuthorizedException":
    case "UserNotFoundException": return "Check your email and password and try again.";
    case "UserNotConfirmedException": return "Confirm your account before signing in.";
    case "PasswordResetRequiredException": return "Contact the account organiser to reset your password.";
    case "InvalidPasswordException":
    case "PasswordHistoryPolicyViolationException": return "Choose a different password that meets the user pool policy.";
    case "TooManyRequestsException":
    case "LimitExceededException": return "Too many attempts. Wait before trying again.";
    default: return "Unable to sign in. Check your connection and try again.";
  }
}

// Keep tokens inside the SDK and request layer. React observes only identity and session status.
export function createCognito(config: LiveConfig, load: () => Promise<Sdk> = async () => {
  // Let the public build omit the live authentication SDK entirely.
  if (import.meta.env?.PUBLIC_DEMO) throw new Error("Cognito is unavailable in the public demo.");
  return (await import("./amplify.ts")).configureAuth(config);
}) {
  const listeners = new Set<() => void>();
  let state: AuthState = { status: "checking" };
  let sdk: Sdk | undefined;
  let controller = new AbortController();
  let restoring: Promise<void> | undefined;
  let reading: ReturnType<Sdk["fetchAuthSession"]> | undefined;

  function publish(next: AuthState) {
    state = next;
    listeners.forEach(listener => listener());
  }

  async function signOut(message?: string) {
    if (state.status === "leaving") return;
    controller.abort();
    publish({ status: "leaving" });
    try {
      // Finish any in-flight SDK refresh before clearing its token store.
      await reading?.catch(() => undefined);
      await sdk?.signOut();
      publish({ status: "guest", message });
    } catch {
      publish({ status: "failed", retrySignOut: true, message: "Sign-out could not finish. Retry or close this tab." });
    }
  }

  async function session() {
    if (!sdk) throw new Error(unavailable);
    reading ??= sdk.fetchAuthSession().finally(() => { reading = undefined; });
    const { tokens } = await reading;
    const access = tokens?.accessToken;
    if (!access) return null;
    const { sub, exp, client_id, token_use } = access.payload;
    const profile = tokens.idToken?.payload;
    if (token_use !== "access" || client_id !== config.userPoolClientId ||
        typeof sub !== "string" || !sub.trim() || typeof exp !== "number" ||
        !Number.isFinite(exp) || exp * 1000 <= Date.now() ||
        (profile && profile.sub !== sub)) {
      throw new InvalidSession();
    }
    const name = [profile?.email, profile?.name].find(value => typeof value === "string" && value.trim());
    return {
      identity: { id: sub, name: typeof name === "string" ? name : sub },
      expiresAt: exp * 1000, access,
    };
  }

  async function restore() {
    if (config.error) {
      publish({ status: "guest" });
      return;
    }
    publish({ status: "checking" });
    try {
      sdk ??= await load();
      const current = await session();
      if (!current) {
        publish({ status: "guest" });
        return;
      }
      controller = new AbortController();
      publish({ status: "ready", identity: current.identity, expiresAt: current.expiresAt });
    } catch (err) {
      if (isInvalidSession(err)) {
        await signOut(expired);
        return;
      }
      publish({ status: "failed", message: unavailable });
    }
  }

  function start() {
    if (state.status === "failed" && state.retrySignOut) return signOut();
    // React StrictMode can mount the startup effect twice.
    if (state.status !== "checking" && state.status !== "failed") return Promise.resolve();
    restoring ??= restore().finally(() => { restoring = undefined; });
    return restoring;
  }

  async function authenticate(input: { email: string; password: string } | { newPassword: string }) {
    if (config.error || !sdk || state.status !== "guest") throw new Error(config.error || unavailable);
    let result;
    try {
      result = "newPassword" in input
        ? await sdk.confirmSignIn({ challengeResponse: input.newPassword })
        : await sdk.signIn({ username: input.email.trim(), password: input.password,
            options: { authFlowType: "USER_SRP_AUTH" } });
    } catch (error) {
      throw new Error(signInMessage(error));
    }

    const step = result.nextStep;
    if (step.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
      if (step.missingAttributes?.length) {
        throw new Error("This account requires additional profile details. Contact the account organiser.");
      }
      return "new-password";
    }
    if (!result.isSignedIn || step.signInStep !== "DONE") {
      throw new Error("This account requires an unsupported sign-in step. Contact the account organiser.");
    }
    const current = await session().catch(() => null);
    if (!current) {
      await signOut("Cognito did not return a usable session. Please sign in again.");
      return "guest";
    }
    controller = new AbortController();
    publish({ status: "ready", identity: current.identity, expiresAt: current.expiresAt });
    return "ready";
  }

  async function getAccessToken() {
    if (state.status !== "ready") throw new Error("Sign in to access handovers.");
    const active = controller;
    let current;
    try {
      current = await session();
    } catch (err) {
      if (active.signal.aborted) throw new Error(expired);
      if (!isInvalidSession(err)) {
        active.abort();
        publish({ status: "failed", message: unavailable });
        throw new Error(unavailable);
      }
    }
    if (active.signal.aborted || active !== controller) throw new Error(expired);
    if (!current || current.identity.id !== state.identity.id) {
      void signOut(expired);
      throw new Error(expired);
    }
    if (current.expiresAt !== state.expiresAt || current.identity.name !== state.identity.name) {
      publish({ status: "ready", identity: current.identity, expiresAt: current.expiresAt });
    }
    return current.access.toString();
  }

  return {
    start, authenticate, getAccessToken, signOut,
    getSnapshot: () => state,
    getSignal: () => controller.signal,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export const cognito = createCognito(liveConfig);
