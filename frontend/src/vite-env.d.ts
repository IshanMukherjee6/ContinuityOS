/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly PUBLIC_DEMO: boolean;
  readonly VITE_USE_MOCKS?: "true" | "false";
  /** Public SAM outputs. Validated before starting live authentication. */
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_COGNITO_USER_POOL_ID?: string;
  readonly VITE_COGNITO_CLIENT_ID?: string;
}
