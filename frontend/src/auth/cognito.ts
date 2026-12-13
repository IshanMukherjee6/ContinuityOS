const TOKEN_STORAGE_KEY = "handover_vault_access_token";
const USER_STORAGE_KEY = "handover_vault_user";

export interface CognitoUserSession {
  userId: string;
  email: string;
  accessToken: string;
}

export async function signInWithCognito(
  email: string,
  _password: string
): Promise<CognitoUserSession> {
  // In production, integrate AWS Amplify Auth or amazon-cognito-identity-js.
  // Tokens must come from Cognito User Pools and never embed AWS IAM credentials.
  const existingToken = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (existingToken) {
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    if (rawUser) {
      return JSON.parse(rawUser) as CognitoUserSession;
    }
  }

  throw new Error(
    `Cognito Hosted UI / SDK sign-in must be configured for ${email}.`
  );
}

export async function signOutCognito(): Promise<void> {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export async function getAccessToken(): Promise<string | null> {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getCurrentUser(): CognitoUserSession | null {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as CognitoUserSession) : null;
}
