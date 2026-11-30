const axios = require("axios");

class MailcowApiError extends Error {
  constructor(message, { code = "MAILCOW_API_ERROR", status = null } = {}) {
    super(message);
    this.name = "MailcowApiError";
    this.code = code;
    this.status = status;
  }
}

function normalizeConfig(env = process.env) {
  const base = String(env.MAILCOW_API_BASE_URL || "").trim();
  const apiKey = String(env.MAILCOW_API_KEY || "").trim();
  if (!base || !apiKey) {
    throw new MailcowApiError("Mailcow API is not configured.", {
      code: "MAILCOW_NOT_CONFIGURED",
    });
  }
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new MailcowApiError("Mailcow API base URL is invalid.", {
      code: "MAILCOW_CONFIG_INVALID",
    });
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || (url.pathname !== "/" && url.pathname !== "")) {
    throw new MailcowApiError("Mailcow API base URL must be an HTTPS origin.", {
      code: "MAILCOW_CONFIG_INVALID",
    });
  }
  const timeout = Number(env.MAILCOW_API_TIMEOUT_MS || 15000);
  return { baseURL: `${url.origin}/api/v1`, apiKey, timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : 15000 };
}

function asArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (payload && typeof payload === "object") return [payload];
  return [];
}

class MailcowApiClient {
  constructor({ env = process.env, httpClient = axios.create } = {}) {
    const config = normalizeConfig(env);
    this.http = httpClient({
      baseURL: config.baseURL,
      timeout: config.timeout,
      headers: {
        "X-API-Key": config.apiKey,
        Accept: "application/json",
      },
    });
  }

  async request(method, path, data) {
    try {
      const response = await this.http.request({ method, url: path, data });
      return { status: response.status, data: response.data };
    } catch (error) {
      const status = Number(error?.response?.status) || null;
      const code = status ? `MAILCOW_HTTP_${status}` : (error?.code || "MAILCOW_UNREACHABLE");
      throw new MailcowApiError(
        status ? `Mailcow API returned HTTP ${status}.` : "Mailcow API could not be reached.",
        { code, status },
      );
    }
  }

  async getDomains() {
    const { data } = await this.request("GET", "/get/domain/all");
    return asArray(data).map((domain) => ({
      name: String(domain.domain_name || domain.domain || "").toLowerCase(),
      active: domain.active === true || String(domain.active) === "1",
      defaultQuotaMiB: Math.floor(Number(domain.def_quota_for_mbox || domain.def_new_mailbox_quota || 0) / 1048576),
      maxQuotaMiB: Math.floor(Number(domain.max_quota_for_mbox || domain.max_new_mailbox_quota || 0) / 1048576),
    })).filter((domain) => domain.name);
  }

  async getMailboxes() {
    const { data } = await this.request("GET", "/get/mailbox/all");
    return asArray(data).map((mailbox) => ({
      email: String(mailbox.username || "").trim().toLowerCase(),
      authsource: String(mailbox.authsource || "").toLowerCase(),
      active: mailbox.active === true || String(mailbox.active) === "1",
    })).filter((mailbox) => mailbox.email);
  }

  async createOidcMailbox({ email, name, quotaMiB, active }) {
    const [localPart, domain] = String(email).split("@");
    return this.request("POST", "/add/mailbox", {
      active: Boolean(active),
      domain,
      local_part: localPart,
      name,
      authsource: "generic-oidc",
      quota: Number(quotaMiB),
      sogo_access: true,
    });
  }

  static responseSucceeded(data) {
    const rows = asArray(data);
    return rows.some((item) => String(item?.type || "").toLowerCase() === "success");
  }
}

module.exports = { MailcowApiClient, MailcowApiError, normalizeConfig, asArray };
