type Settings = Pick<ImportMetaEnv, "VITE_API_BASE_URL" | "VITE_COGNITO_USER_POOL_ID" | "VITE_COGNITO_CLIENT_ID">;

export function readConfig(env: Settings) {
  const baseUrl = env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
  const userPoolId = env.VITE_COGNITO_USER_POOL_ID?.trim() ?? "";
  const userPoolClientId = env.VITE_COGNITO_CLIENT_ID?.trim() ?? "";
  const missing = [
    !baseUrl && "VITE_API_BASE_URL",
    !userPoolId && "VITE_COGNITO_USER_POOL_ID",
    !userPoolClientId && "VITE_COGNITO_CLIENT_ID",
  ].filter(Boolean);
  let error = "";
  if (missing.length) {
    error = "Live sign-in is unavailable. Configure " + missing.join(", ") + " and restart or rebuild the frontend.";
  } else if (!/^[a-z0-9-]+-\d+_[a-zA-Z0-9]+$/.test(userPoolId) || !/^[\w+]+$/.test(userPoolClientId)) {
    error = "Invalid Cognito configuration. Check the User Pool ID and public App Client ID.";
  } else {
    let url: URL | undefined;
    try { url = new URL(baseUrl); } catch { /* Invalid URLs are handled below. */ }
    if (url?.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      error = "VITE_API_BASE_URL must be an HTTPS API URL without credentials, query parameters or fragments.";
    }
  }
  return { baseUrl, userPoolId, userPoolClientId, error };
}

export type LiveConfig = ReturnType<typeof readConfig>;
export const liveConfig = readConfig({
  VITE_API_BASE_URL: import.meta.env?.VITE_API_BASE_URL,
  VITE_COGNITO_USER_POOL_ID: import.meta.env?.VITE_COGNITO_USER_POOL_ID,
  VITE_COGNITO_CLIENT_ID: import.meta.env?.VITE_COGNITO_CLIENT_ID,
});
