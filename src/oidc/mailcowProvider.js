const LoginService = require("../services/loginService");
const { getRedisClient } = require("../lib/sessionStore");

const PREFIX = "pulsework:oidc:mailcow:v1:";

function requiredConfig() {
  const keys = [
    "OIDC_ISSUER_URL",
    "OIDC_MAILCOW_CLIENT_ID",
    "OIDC_MAILCOW_CLIENT_SECRET",
    "OIDC_MAILCOW_REDIRECT_URI",
    "OIDC_JWKS_JSON",
    "OIDC_COOKIE_SIGNING_KEY",
    "FRONTEND_URL",
  ];
  const missing = keys.filter((key) => !process.env[key]);
  if (missing.length) return { missing };

  const issuer = new URL(process.env.OIDC_ISSUER_URL);
  const redirectUri = new URL(process.env.OIDC_MAILCOW_REDIRECT_URI);
  const frontend = new URL(process.env.FRONTEND_URL);
  if (issuer.protocol !== "https:" || redirectUri.protocol !== "https:" || frontend.protocol !== "https:") {
    throw new Error("OIDC issuer, Mailcow redirect URI, and frontend origin must use HTTPS");
  }
  if (issuer.search || issuer.hash || redirectUri.search || redirectUri.hash) {
    throw new Error("OIDC issuer and redirect URI must not contain query or fragment components");
  }
  let jwks;
  try {
    jwks = JSON.parse(process.env.OIDC_JWKS_JSON);
  } catch {
    throw new Error("OIDC_JWKS_JSON must be valid JSON");
  }
  if (!Array.isArray(jwks.keys) || !jwks.keys.some((key) => key.d && key.kid)) {
    throw new Error("OIDC_JWKS_JSON must contain a stable private signing key with kid and d");
  }
  if (process.env.OIDC_COOKIE_SIGNING_KEY.length < 32) {
    throw new Error("OIDC_COOKIE_SIGNING_KEY must be at least 32 characters");
  }
  if (process.env.OIDC_MAILCOW_AUTO_PROVISION === "true") {
    throw new Error("Automatic mailbox provisioning is deliberately unsupported until approved domain/template rules are implemented");
  }
  return {
  issuer: issuer.href.replace(/\/$/, ""),
  redirectUri: process.env.OIDC_MAILCOW_REDIRECT_URI.trim(),
  jwks,
  frontend
};
}

function adapterFactory() {
  return class RedisOidcAdapter {
    constructor(model) {
      this.model = model;
      this.redis = getRedisClient();
    }

    key(id) { return `${PREFIX}${this.model}:${id}`; }
    uidKey(uid) { return `${PREFIX}${this.model}:uid:${uid}`; }
    userCodeKey(code) { return `${PREFIX}${this.model}:user-code:${code}`; }
    grantKey(id) { return `${PREFIX}grant:${id}`; }

    async upsert(id, payload, expiresIn) {
      const value = JSON.stringify(payload.toJSON ? payload.toJSON() : payload);
      const ttl = Math.max(1, Number(expiresIn) || 600);
      await this.redis.set(this.key(id), value, "EX", ttl);
      if (payload.uid) await this.redis.set(this.uidKey(payload.uid), id, "EX", ttl);
      if (payload.userCode) await this.redis.set(this.userCodeKey(payload.userCode), id, "EX", ttl);
      if (payload.grantId && ["AuthorizationCode", "AccessToken", "RefreshToken", "DeviceCode", "BackchannelAuthenticationRequest", "PreAuthorizedCode"].includes(this.model)) {
        const grantKey = this.grantKey(payload.grantId);
        await this.redis.sadd(grantKey, this.key(id));
        await this.redis.expire(grantKey, ttl);
      }
    }

    async find(id) {
      const value = await this.redis.get(this.key(id));
      return value ? JSON.parse(value) : undefined;
    }

    async findByUid(uid) {
      const id = await this.redis.get(this.uidKey(uid));
      return id ? this.find(id) : undefined;
    }

    async findByUserCode(code) {
      const id = await this.redis.get(this.userCodeKey(code));
      return id ? this.find(id) : undefined;
    }

    async consume(id) {
      const key = this.key(id);
      const value = await this.redis.get(key);
      if (!value) return;
      const ttl = await this.redis.ttl(key);
      const payload = JSON.parse(value);
      payload.consumed = Math.floor(Date.now() / 1000);
      if (ttl > 0) await this.redis.set(key, JSON.stringify(payload), "EX", ttl);
      else await this.redis.set(key, JSON.stringify(payload));
    }

    async destroy(id) {
      const key = this.key(id);
      const value = await this.redis.get(key);
      if (value) {
        const payload = JSON.parse(value);
        if (payload.uid) await this.redis.del(this.uidKey(payload.uid));
        if (payload.userCode) await this.redis.del(this.userCodeKey(payload.userCode));
        if (payload.grantId) await this.redis.srem(this.grantKey(payload.grantId), key);
      }
      await this.redis.del(key);
    }

    async revokeByGrantId(grantId) {
      const index = this.grantKey(grantId);
      const keys = await this.redis.smembers(index);
      if (keys.length) await this.redis.del(...keys);
      await this.redis.del(index);
    }
  };
}

function sessionUser(req) {
  const user = req?.session?.user;
  if (!user || user.isCommonLogin || !user.employeeId || !user.orgId) return null;
  if (String(user.role || "").toLowerCase() === "superadmin") return null;
  return user;
}

async function resolveSessionAccount(req) {
  const user = sessionUser(req);
  if (!user) return null;
  const lastActive = Number(req.session?.lastActive);
  if (!lastActive || Date.now() - lastActive > 5 * 60 * 1000) return null;
  return LoginService.fetchMailAccount(user.employeeId, user.orgId);
}

async function initializeMailcowOidc(app, { adapterOverride } = {}) {
  const config = requiredConfig();
  if (config.missing) {
    console.warn(`[mail-oidc] Disabled; missing configuration: ${config.missing.join(", ")}`);
    return false;
  }

  const { default: Provider, interactionPolicy } = await import("oidc-provider");
  const { Check } = interactionPolicy;
  const policy = interactionPolicy.base();
  policy.get("login").checks.unshift(new Check(
    "pulsework_session_required",
    "A current, mailbox-enabled PulseWork employee session is required",
    async (ctx) => {
      const account = await resolveSessionAccount(ctx.req);
      return !account || account.sub !== ctx.oidc.session.accountId;
    },
  ));

  const ttl = Math.max(60, Number(process.env.OIDC_SESSION_MAX_AGE_SECONDS) || 300);
  const provider = new Provider(config.issuer, {
    adapter: adapterOverride || adapterFactory(),
    jwks: config.jwks,
    clients: [{
      client_id: process.env.OIDC_MAILCOW_CLIENT_ID,
      client_secret: process.env.OIDC_MAILCOW_CLIENT_SECRET,
      redirect_uris: [config.redirectUri],
      response_types: ["code"],
      grant_types: ["authorization_code"],
      token_endpoint_auth_method: "client_secret_post",
    }],
    scopes: ["openid", "profile", "email", "mailcow_template"],
    claims: {
      openid: ["sub"],
      profile: ["name"],
      email: ["email", "email_verified"],
      mailcow_template: ["mailcow_template"],
    },
    findAccount: async (_ctx, sub) => {
      const account = await LoginService.fetchMailAccountBySub(sub);
      if (!account) return undefined;
      return {
        accountId: account.sub,
        claims: async () => ({
          sub: account.sub,
          email: account.email,
          name: account.name,
          email_verified: account.email_verified,
          ...(process.env.OIDC_MAILCOW_DEFAULT_TEMPLATE
            ? { mailcow_template: process.env.OIDC_MAILCOW_DEFAULT_TEMPLATE }
            : {}),
        }),
      };
    },
    renderError: async (ctx) => {
      ctx.type = "text/plain";
      ctx.body = "OIDC request failed.";
    },
    interactions: {
      policy,
      url: (_ctx, interaction) => `/oidc/interaction/${interaction.uid}`,
    },
    features: {
      devInteractions: { enabled: false },
      registration: { enabled: false },
      registrationManagement: { enabled: false },
      backchannelLogout: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      revocation: { enabled: false },
      introspection: { enabled: false },
    },
    cookies: {
      keys: [process.env.OIDC_COOKIE_SIGNING_KEY],
      short: { sameSite: "lax", secure: true, httpOnly: true, path: "/oidc" },
      long: { sameSite: "lax", secure: true, httpOnly: true, path: "/oidc" },
    },
    ttl: {
      Session: ttl,
      Interaction: ttl,
      AuthorizationCode: 60,
      AccessToken: 60,
      IdToken: 60,
      Grant: ttl,
    },
    clientDefaults: { id_token_signed_response_alg: "RS256" },
    responseTypes: ["code"],
    pkce: { required: (_ctx, client) => client.clientAuthMethod === "none" },
   });

  // TEMPORARY LOCAL DEVELOPMENT DIAGNOSTICS
  // Do not log cookies, tokens, authorization parameters or request headers.
  provider.on("server_error", (ctx, error) => {
    console.error("[mail-oidc][SERVER-ERROR]", {
      method: ctx?.method,
      path: ctx?.path,
      errorName: error?.name,
      errorMessage: error?.message,
      errorStack: error?.stack,
      causeName: error?.cause?.name,
      causeMessage: error?.cause?.message,
      causeStack: error?.cause?.stack,
    });
  });

  provider.on("authorization.error", (ctx, error) => {
    console.error("[mail-oidc][AUTHORIZATION-ERROR]", {
      method: ctx?.method,
      path: ctx?.path,
      errorName: error?.name,
      errorMessage: error?.message,
    });
  });

  // The installed Express app is behind a trusted TLS reverse proxy.
  provider.proxy = true;

  app.use("/oidc", (req, res, next) => {
    const issuerOrigin = new URL(config.issuer).origin;
    const publicHost = req.get("x-forwarded-host") || req.get("host");
    let forwardedOrigin;
    try {
      forwardedOrigin = new URL(`${req.protocol}://${publicHost}`).origin;
    } catch {
      return res.status(400).send("Invalid OIDC host or scheme.");
    }
    if (forwardedOrigin !== issuerOrigin) {
      return res.status(400).send("Invalid OIDC host or scheme.");
    }
   const allowedFrameOrigins = [
  new URL(config.redirectUri).origin,
  config.frontend.origin,
];

res.setHeader(
  "Content-Security-Policy",
  `frame-ancestors ${[...new Set(allowedFrameOrigins)].join(" ")};`,
);
    next();
  });
  app.get("/oidc/interaction/:uid", async (req, res, next) => {
    try {
      const account = await resolveSessionAccount(req);
      if (!account) {
        const loginUrl = new URL("/", config.frontend);
        loginUrl.searchParams.set("returnTo", `${config.issuer}/interaction/${encodeURIComponent(req.params.uid)}`);
        return res.redirect(303, loginUrl.href);
      }
      const details = await provider.interactionDetails(req, res);
      const result = {};
      if (details.prompt.name === "login") {
  result.login = { accountId: account.sub, remember: false };
} else if (details.prompt.name === "consent") {
        const grant = new provider.Grant({ accountId: account.sub, clientId: details.params.client_id });
        const scopes = String(details.params.scope || "openid").split(/\s+/).filter((scope) => ["openid", "profile", "email", "mailcow_template"].includes(scope));
        grant.addOIDCScope(scopes.join(" "));
        const grantId = await grant.save();
        result.consent = { grantId };
      } else {
        return res.status(400).send("Unsupported OIDC interaction.");
      }
      await provider.interactionFinished(req, res, result, { mergeWithLastSubmission: false });
    } catch (err) {
      next(err);
    }
  });
  app.use("/oidc", provider.callback());

  console.info("[mail-oidc] Provider enabled", { issuer: config.issuer, clientId: process.env.OIDC_MAILCOW_CLIENT_ID });
  return true;
}

module.exports = { initializeMailcowOidc, resolveSessionAccount, sessionUser, requiredConfig };
