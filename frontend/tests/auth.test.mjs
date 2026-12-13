import { test } from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/auth/config.ts";
import { createCognito } from "../src/auth/cognito.ts";
import { createApiRequest } from "../src/api/client.ts";

// Fictional values only. No network transport or AWS resources are used.
const settings = {
  VITE_API_BASE_URL: "https://api.example.invalid/test/",
  VITE_COGNITO_USER_POOL_ID: "xx-test-1_Fictional",
  VITE_COGNITO_CLIENT_ID: "fictionalclient",
};
const config = readConfig(settings);
const credentials = { email: "member@example.invalid", password: "fictional-input" };
const done = { isSignedIn: true, nextStep: { signInStep: "DONE" } };
const nextTick = () => new Promise(resolve => setImmediate(resolve));

function session(value = "fictional-access", overrides = {}) {
  const payload = {
    sub: "member-1", exp: Date.now() / 1000 + 3600, client_id: config.userPoolClientId,
    token_use: "access", ...overrides,
  };
  return {
    tokens: {
      accessToken: { payload, toString: () => value },
      idToken: { payload: { sub: payload.sub, email: credentials.email }, toString: () => "fictional-id" },
    },
  };
}

async function setup(initial = {}) {
  const sdk = {
    fetchAuthSession: async () => initial,
    signOut: async () => {},
    signIn: async () => done,
    confirmSignIn: async () => done,
  };
  const auth = createCognito(config, async () => sdk);
  await auth.start();
  return { auth, sdk };
}

test("incomplete configuration blocks both SDK initialization and API requests", async () => {
  for (const key of Object.keys(settings)) {
    const invalid = readConfig({ ...settings, [key]: " " });
    assert.ok(invalid.error.includes(key));
    let called = false;
    const unexpected = () => { called = true; };
    const auth = createCognito(invalid, unexpected);
    await auth.start();
    await assert.rejects(auth.authenticate(credentials));
    await assert.rejects(createApiRequest(invalid, auth, unexpected)("/handovers"), { code: "CONFIGURATION" });
    assert.equal(called, false);
  }
  for (const url of ["http://api.invalid", "https://name@api.invalid", "invalid", "https://api.invalid/?x"]) {
    assert.ok(readConfig({ ...settings, VITE_API_BASE_URL: url }).error);
  }
});

test("failure and unsupported challenges cannot establish a session or send requests", async () => {
  const { auth, sdk } = await setup();
  sdk.signIn = async () => { throw Object.assign(new Error("private provider error"), { name: "NotAuthorizedException" }); };
  await assert.rejects(auth.authenticate(credentials), /Check your email/);
  sdk.signIn = async () => ({ isSignedIn: false, nextStep: { signInStep: "CONFIRM_SIGN_IN_WITH_TOTP_CODE" } });
  await assert.rejects(auth.authenticate(credentials), /unsupported/);
  assert.equal(auth.getSnapshot().status, "guest");
  let sent = false;
  await assert.rejects(createApiRequest(config, auth, () => { sent = true; })("/handovers"), { status: 401 });
  assert.equal(sent, false);
});

test("successful SRP sign-in uses access-token sub and does not expose tokens in identity", async () => {
  const { auth, sdk } = await setup();
  let flow;
  sdk.signIn = async input => {
    flow = input.options.authFlowType;
    sdk.fetchAuthSession = async () => session();
    return done;
  };
  assert.equal(await auth.authenticate(credentials), "ready");
  assert.equal(flow, "USER_SRP_AUTH");
  assert.deepEqual(auth.getSnapshot().identity, { id: "member-1", name: credentials.email });
  assert.doesNotMatch(JSON.stringify(auth.getSnapshot()), /fictional-access|fictional-id/);
});

test("new-password challenge remains signed out until confirmSignIn succeeds", async () => {
  const { auth, sdk } = await setup();
  const nextStep = { signInStep: "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED" };
  sdk.signIn = async () => ({ isSignedIn: false, nextStep });
  assert.equal(await auth.authenticate(credentials), "new-password");
  assert.equal(auth.getSnapshot().status, "guest");
  sdk.confirmSignIn = async input => {
    if (!input.challengeResponse) throw new Error();
    sdk.fetchAuthSession = async () => session();
    return done;
  };
  assert.equal(await auth.authenticate({ newPassword: "fictional-replacement" }), "ready");
});

test("restore checks session and each request obtains the current access token, never the ID token", async () => {
  const { auth, sdk } = await setup(session());
  assert.equal(auth.getSnapshot().identity.id, "member-1");
  sdk.fetchAuthSession = async () => session("fictional-renewal");
  let sent;
  const request = createApiRequest(config, auth, async (url, options) => {
    sent = { url, options };
    return Response.json({ ok: true });
  });
  assert.deepEqual(await request("/handovers", { method: "POST", body: "{}" }), { ok: true });
  assert.equal(sent.url, "https://api.example.invalid/test/handovers");
  assert.equal(sent.options.headers.get("Authorization"), "Bearer fictional-renewal");
  assert.equal(sent.options.body, "{}");
  assert.equal(sent.options.redirect, "error");
});

test("expired, wrong-client and wrong-token sessions cannot restore", async () => {
  for (const invalid of [{ exp: 1 }, { token_use: "id" }, { client_id: "other" }, { sub: "" }]) {
    const { auth } = await setup(session("invalid", invalid));
    assert.equal(auth.getSnapshot().status, "guest");
    assert.equal(auth.getSnapshot().identity, undefined);
  }
});

test("missing refresh session or changed sub clears previous identity", async () => {
  for (const result of [{}, session("other", { sub: "member-2" })]) {
    const { auth, sdk } = await setup(session());
    sdk.fetchAuthSession = async () => result;
    await assert.rejects(auth.getAccessToken());
    await nextTick();
    assert.equal(auth.getSnapshot().status, "guest");
    assert.match(auth.getSnapshot().message, /expired/);
  }
});

test("transient session failure hides private content and supports retry without sign-out", async () => {
  const { auth, sdk } = await setup(session());
  let attempts = 0;
  sdk.signOut = async () => { attempts++; };
  sdk.fetchAuthSession = async () => { throw new TypeError("offline"); };
  await assert.rejects(auth.getAccessToken());
  assert.equal(auth.getSnapshot().status, "failed");
  assert.equal(auth.getSnapshot().identity, undefined);
  assert.equal(attempts, 0);
  sdk.fetchAuthSession = async () => session();
  await auth.start();
  assert.equal(auth.getSnapshot().status, "ready");
});

test("sign-out drops private state immediately and discards late API results", async () => {
  const { auth, sdk } = await setup(session());
  let signedOut = false;
  sdk.signOut = async () => { signedOut = true; };
  const deferred = Promise.withResolvers();
  const request = createApiRequest(config, auth, () => deferred.promise);
  const pending = request("/handovers");
  await nextTick();
  const leaving = auth.signOut();
  assert.equal(auth.getSnapshot().identity, undefined);
  await leaving;
  assert.equal(signedOut, true);
  assert.equal(auth.getSnapshot().status, "guest");
  deferred.resolve(Response.json([]));
  await assert.rejects(pending, { name: "AbortError" });
});

test("401 clears the workspace without replaying writes", async () => {
  const { auth } = await setup(session());
  let calls = 0;
  const request = createApiRequest(config, auth, async () => {
    calls++;
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  });
  await assert.rejects(request("/handovers", { method: "POST" }), { status: 401 });
  await nextTick();
  assert.equal(calls, 1);
  assert.equal(auth.getSnapshot().status, "guest");
  assert.match(auth.getSnapshot().message, /sign in again/);
});

test("field validation, forbidden, missing, concurrent, server and network failures stay distinct", async () => {
  const { auth } = await setup(session());
  const details = [{ field: "title", message: "Title required" }];
  for (const status of [400, 403, 404, 409, 500]) {
    const request = createApiRequest(config, auth, async () => Response.json({
      error: "HTTP_" + status, message: status === 500 ? "private provider error" : "Request failed", details,
    }, { status }));
    await assert.rejects(request("/handovers"), err => {
      assert.equal(err.status, status);
      assert.equal(err.code, "HTTP_" + status);
      if (status === 400) assert.deepEqual(err.details, details);
      assert.doesNotMatch(err.message, /private provider/);
      return true;
    });
  }
  const offline = createApiRequest(config, auth, async () => { throw new TypeError(); });
  await assert.rejects(offline("/handovers"), { code: "NETWORK" });
  assert.equal(auth.getSnapshot().status, "ready");
});

test("installed Amplify SDK initializes an empty session without network access", async t => {
  const transport = t.mock.method(globalThis, "fetch", async () => { throw new Error("Offline test"); });
  const auth = createCognito(config);
  await auth.start();
  assert.equal(auth.getSnapshot().status, "guest");
  assert.equal(transport.mock.callCount(), 0);
});

test("production routes with no session render no private shell, including deep links", async () => {
  const { createServer } = await import("vite");
  const { createElement: h } = await import("react");
  const { renderToString } = await import("react-dom/server");
  const { MemoryRouter } = await import("react-router-dom");
  const server = await createServer({
    configFile: false, envDir: false, envPrefix: "F04_TEST_ONLY_",
    server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
  });
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.tsx");
    const { cognito } = await server.ssrLoadModule("/src/auth/cognito.ts");
    const render = path => renderToString(h(MemoryRouter, { initialEntries: [path] }, h(App)));
    assert.match(render("/"), /Checking your session/);
    await cognito.start();
    assert.equal(cognito.getSnapshot().status, "guest");
    for (const path of ["/", "/handovers", "/handovers/new", "/handovers/test", "/knowledge-debt", "/simulator"]) {
      assert.equal(render(path), "");
    }
    assert.match(render("/sign-in"), /Live sign-in is unavailable/);
  } finally {
    await server.close();
  }
});
