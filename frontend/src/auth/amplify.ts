import { Amplify } from "aws-amplify";
import { confirmSignIn, fetchAuthSession, signIn, signOut } from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { sessionStorage } from "aws-amplify/utils";
import type { LiveConfig } from "./config";

export function configureAuth({ userPoolId, userPoolClientId }: LiveConfig) {
  Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId, loginWith: { email: true } } } });
  // SDK-managed, per-tab storage survives refresh without sharing the demo session.
  cognitoUserPoolsTokenProvider.setKeyValueStorage(sessionStorage);
  return { signIn, confirmSignIn, fetchAuthSession, signOut };
}
