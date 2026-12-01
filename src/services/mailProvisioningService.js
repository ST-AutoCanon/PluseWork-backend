const queries = require("../constants/mailProvisioningQueries");
const { getTenantPoolByOrgId } = require("../db/tenantPoolManager");
const { MailcowApiClient } = require("./mailcowApiClient");
const {
  isValidMailboxAddress,
  generateMailboxAddress,
} = require("../utils/mailboxAddress");

function api() {
  return new MailcowApiClient();
}
function safeError(err) {
  return {
    code: String(err?.code || "PROVISIONING_FAILED").slice(0, 80),
    message: String(err?.message || "Provisioning failed.").slice(0, 450),
    status: err?.status || null,
  };
}
function enabledDomain(domains, name) {
  return domains.find(
    (d) => d.name === String(name || "").toLowerCase() && d.active,
  );
}
async function recordEvent(
  pool,
  jobId,
  op,
  email,
  status,
  actor,
  error = {},
  httpStatus = null,
) {
  await pool.execute(queries.INSERT_EVENT, [
    jobId,
    op,
    email,
    status,
    httpStatus,
    error.code || null,
    error.message || null,
    actor,
  ]);
}
async function settings(pool, orgId) {
  const [rows] = await pool.execute(queries.GET_SETTINGS, [orgId]);
  return rows[0] || null;
}
async function getDomains() {
  return api().getDomains();
}
async function getConnection(pool, orgId) {
  try {
    const domains = await getDomains();
    await pool.execute(queries.RECORD_CONNECTION_TEST, [
      orgId,
      "success",
      `Connected; ${domains.length} domain(s) available.`,
    ]);
    return { connected: true, domains };
  } catch (e) {
    const x = safeError(e);
    await pool.execute(queries.RECORD_CONNECTION_TEST, [
      orgId,
      "failed",
      x.message,
    ]);
    return { connected: false, error: x.message, code: x.code, domains: [] };
  }
}
async function saveSettings(pool, orgId, input, actor) {
  const domain = String(input.mailDomain || "").toLowerCase();
  const fmt = String(input.emailFormat || "");
  const quota = Number(input.defaultQuotaMiB);
  const domains = await getDomains();
  const selected = enabledDomain(domains, domain);
  if (!selected)
    throw Object.assign(
      new Error("Select an active domain available in Mailcow."),
      { status: 400, code: "DOMAIN_NOT_AVAILABLE" },
    );
  if (!["first.last", "firstlast", "employeeId"].includes(fmt))
    throw Object.assign(new Error("Email format is invalid."), { status: 400 });
  if (
    !Number.isInteger(quota) ||
    quota < 1 ||
    (selected.maxQuotaMiB > 0 && quota > selected.maxQuotaMiB)
  )
    throw Object.assign(
      new Error("Mailbox quota exceeds the selected domain limits."),
      { status: 400 },
    );
  await pool.execute(queries.UPSERT_SETTINGS, [
    orgId,
    domain,
    fmt,
    quota,
    input.mailboxActive === false ? 0 : 1,
    input.autoProvisionEnabled === true ? 1 : 0,
    actor,
  ]);
  return settings(pool, orgId);
}
async function listEmployees(pool, orgId) {
  const rows = [];
  const pageSize = 500;
  let cursor = "";
  let page;
  do {
    [page] = await pool.execute(queries.LIST_EMPLOYEES, [orgId, cursor]);
    rows.push(...page);
    if (page.length) cursor = page[page.length - 1].employee_id;
  } while (page.length === pageSize);
  const mailboxes = await api().getMailboxes();
  const mailboxMap = new Map(mailboxes.map((m) => [m.email, m]));
  return rows.map((e) => {
    const mailbox = mailboxMap.get(String(e.mailbox_email || "").toLowerCase());
    return {
      employeeId: e.employee_id,
      employee_id: e.employee_id,
      first_name: e.first_name,
      last_name: e.last_name,
      name: [e.first_name, e.middle_name, e.last_name]
        .filter(Boolean)
        .join(" "),
      department: e.department || "",
      personalEmail: e.personal_email || "",
      hrmsEmail: e.email || "",
      officialEmail: e.email || null,
      email: e.email || "",
      mailboxEmail: e.mailbox_email || null,
      mailbox_email: e.mailbox_email || null,
      provisioningEmail: e.provisioning_email || "",
      proposedEmail: e.provisioning_email || e.mailbox_email || e.email || "",
      mailEnabled: Number(e.mail_enabled) === 1,
      mail_enabled: Number(e.mail_enabled) === 1,
      mailboxVerified: Number(e.mailbox_email_verified) === 1,
      mailcowCreated: Number(e.mailcow_created) === 1,
      mailboxExists: Boolean(mailbox),
      mailcowActive: Boolean(mailbox?.active),
      mailcowAuthsource: mailbox?.authsource || null,
      status:
        e.provisioning_status === "unlinked"
          ? "Unlinked (mailbox retained)"
          : Number(e.mail_enabled) === 1 || e.mailbox_email
            ? "Already mapped"
            : e.provisioning_status === "failed"
              ? "Failed"
              : e.provisioning_status === "reconciliation_required"
                ? "Reconciliation required"
                : e.provisioning_status === "queued"
                  ? "Ready to provision"
                  : e.provisioning_status === "cancelled"
                    ? "Cancelled"
                    : "Not provisioned",
      details: e.provisioning_error_message || "",
      provisioningStatus: e.provisioning_status || null,
      attemptCount: Number(e.attempt_count) || 0,
      mailcowHttpStatus: e.mailcow_http_status || null,
    };
  });
}
async function preview(pool, orgId) {
  const cfg = await settings(pool, orgId);
  if (!cfg?.mail_domain)
    throw Object.assign(
      new Error("Configure an active Mailcow domain first."),
      { status: 409, code: "SETTINGS_REQUIRED" },
    );
  const employees = await listEmployees(pool, orgId);
  const [mailboxes, occupied, aliases] = await Promise.all([
    api().getMailboxes(),
    pool.execute(queries.LIST_OCCUPIED_EMAILS, [orgId]),
    pool.execute(queries.LIST_EMAIL_ALIASES),
  ]);
  const used = new Set(
    [
      ...occupied[0].flatMap((x) => [x.email, x.mailbox_email]),
      ...aliases[0].map((x) => x.email),
    ]
      .filter(Boolean)
      .map((x) => String(x).toLowerCase()),
  );
  const mailcow = new Map(mailboxes.map((m) => [m.email, m]));
  const proposed = new Set();
  return employees.map((e) => {
    const mapped = String(e.mailboxEmail || "").toLowerCase();
    const currentOfficial = String(
      e.officialEmail || e.hrmsEmail || "",
    ).toLowerCase();
    let address =
      mapped ||
      String(e.provisioningEmail || "").toLowerCase() ||
      (currentOfficial.endsWith(`@${cfg.mail_domain}`) ? currentOfficial : "");
    if (!address) {
      try {
        address = generateMailboxAddress(
          e,
          cfg.email_format,
          cfg.mail_domain,
          new Set([...used, ...proposed, ...mailboxes.map((m) => m.email)]),
        ).email;
      } catch {
        address = "";
      }
    }
    let status = "Ready to provision",
      details = "";
    if (e.mailEnabled || mapped) {
      status = "Already mapped";
      details = "Existing employee mail mapping is preserved.";
    } else if (!address) {
      status = "Invalid employee";
      details = "Employee record cannot produce a valid address.";
    } else if (
      used.has(address) &&
      address !== String(e.hrmsEmail || "").toLowerCase()
    ) {
      status = "Conflict";
      details = "Address is assigned to another employee or alias.";
    } else if (mailcow.has(address)) {
      if (
        e.mailcowCreated &&
        e.provisioningStatus === "reconciliation_required" &&
        mailcow.get(address).authsource === "generic-oidc"
      ) {
        status = "Reconciliation required";
        details =
          "Mailcow creation was recorded; retry will reconcile the HRMS mapping.";
      } else {
        status = "Conflict";
        details =
          mailcow.get(address).authsource === "generic-oidc"
            ? "Mailbox exists without a matching provisioning record; review ownership."
            : "Existing mailbox uses a different authentication source.";
      }
    }
    if (address) proposed.add(address);
    if (status === "Ready to provision" && e.provisioningStatus === "failed") {
      status = "Failed";
      details =
        e.details ||
        "Previous provisioning attempt failed; retry is available.";
    } else if (
      status === "Ready to provision" &&
      e.provisioningStatus === "reconciliation_required"
    ) {
      status = "Reconciliation required";
      details =
        e.details ||
        "Mailcow may already contain this mailbox; reconcile the existing record.";
    }
    const existingBox = mailcow.get(address);
    return {
      employeeId: e.employeeId,
      name: e.name,
      department: e.department,
      hrmsEmail: e.hrmsEmail,
      officialEmail: e.officialEmail,
      personalEmail: e.personalEmail,
      mailboxEmail: e.mailboxEmail,
      proposedEmail: address || "",
      mailEnabled: e.mailEnabled,
      mailboxVerified: e.mailboxVerified,
      mailcowCreated: e.mailcowCreated,
      mailboxExists: Boolean(existingBox),
      mailcowActive: Boolean(existingBox?.active),
      status,
      details,
      provisioningStatus: e.provisioningStatus,
    };
  });
}
async function provisionOne(orgId, employeeId, email, actor) {
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  let jobId = null;
  let ownsJob = false;
  let created = false;
  let mailcowPreviouslyCreated = false;
  let mailStatus = null;
  let connReleased = false;
  let transactionCommitted = false;
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [
      employeeId,
      orgId,
    ]);
    const e = rows[0];
    if (
      !e ||
      e.status !== "Active" ||
      ["superadmin", "common_login", "commonlogin"].includes(
        String(e.role || "").toLowerCase(),
      )
    )
      throw Object.assign(
        new Error("Employee is not eligible for mailbox provisioning."),
        { code: "EMPLOYEE_INELIGIBLE" },
      );
    if (Number(e.mail_enabled) === 1 || e.mailbox_email)
      throw Object.assign(
        new Error(
          "Employee already has a mailbox mapping; existing values were preserved.",
        ),
        { code: "ALREADY_MAPPED" },
      );
    const addr = String(email || "")
      .trim()
      .toLowerCase();
    if (!isValidMailboxAddress(addr))
      throw Object.assign(new Error("Mailbox address is invalid."), {
        code: "INVALID_EMAIL",
      });
    const cfg = await settings(conn, orgId);
    if (!cfg?.mail_domain || !addr.endsWith(`@${cfg.mail_domain}`))
      throw Object.assign(
        new Error(
          "Address must use the organization’s configured Mailcow domain.",
        ),
        { code: "DOMAIN_MISMATCH" },
      );
    const [owners] = await conn.execute(queries.FIND_EMAIL_OWNER, [
      orgId,
      employeeId,
      addr,
      addr,
      employeeId,
      addr,
    ]);
    if (owners.length)
      throw Object.assign(
        new Error("Address is already assigned to another employee."),
        { code: "EMAIL_CONFLICT" },
      );
    await conn.execute(queries.CREATE_JOB_IF_MISSING, [
      employeeId,
      addr,
      e.email,
      actor,
    ]);
    const [jobs] = await conn.execute(queries.GET_JOB_FOR_UPDATE, [employeeId]);
    const job = jobs[0];
    jobId = job.id;
    mailcowPreviouslyCreated = Number(job.mailcow_created) === 1;
    if (
      job.status === "provisioning" &&
      Date.now() - new Date(job.updated_at).getTime() < 15 * 60 * 1000
    )
      throw Object.assign(
        new Error(
          "This employee already has a provisioning request in progress.",
        ),
        { code: "PROVISIONING_IN_PROGRESS" },
      );
    await conn.execute(queries.START_JOB, [addr, e.email, actor, jobId]);
    ownsJob = true;
    await conn.commit();
    transactionCommitted = true;
    conn.release();
    connReleased = true;
    const domains = await api().getDomains();
    const domain = enabledDomain(domains, cfg.mail_domain);
    if (!domain)
      throw Object.assign(
        new Error("Configured Mailcow domain is unavailable."),
        { code: "DOMAIN_NOT_AVAILABLE" },
      );
    const client = api();
    const existing = (await client.getMailboxes()).find(
      (m) => m.email === addr,
    );
    if (existing) {
      if (!mailcowPreviouslyCreated || existing.authsource !== "generic-oidc")
        throw Object.assign(
          new Error(
            "Mailbox already exists without a verified prior provisioning record; administrator review is required.",
          ),
          { code: "MAILBOX_CONFLICT" },
        );
    } else {
      const result = await client.createOidcMailbox({
        email: addr,
        name: [e.first_name, e.last_name].filter(Boolean).join(" "),
        quotaMiB: cfg.default_quota_mib,
        active: !!cfg.mailbox_active,
      });
      mailStatus = result.status;
      if (!MailcowApiClient.responseSucceeded(result.data))
        throw Object.assign(
          new Error("Mailcow did not confirm mailbox creation."),
          { code: "MAILCOW_CREATE_REJECTED", status: result.status },
        );
      created = true;
    }
    const verify = (await client.getMailboxes()).find((m) => m.email === addr);
    if (!verify || verify.authsource !== "generic-oidc")
      throw Object.assign(
        new Error("Mailbox was not verified with Generic-OIDC authentication."),
        { code: "MAILBOX_VERIFY_FAILED", status: mailStatus },
      );
    await pool.execute(queries.UPDATE_JOB_RESULT, [
      "reconciliation_required",
      created || mailcowPreviouslyCreated ? 1 : 0,
      mailStatus,
      null,
      null,
      jobId,
    ]);
    const link = await pool.getConnection();
    try {
      await link.beginTransaction();
      const [[current]] = await link.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [
        employeeId,
        orgId,
      ]);
      if (!current || current.mailbox_email || Number(current.mail_enabled))
        throw Object.assign(
          new Error("Employee mapping changed during provisioning."),
          { code: "MAPPING_CONFLICT" },
        );
      if (current.email && String(current.email).toLowerCase() !== addr)
        await link.execute(queries.INSERT_EMAIL_ALIAS, [
          current.email,
          employeeId,
        ]);
      const previousVerified = Number(current.mailbox_email_verified) === 1;
      await link.execute(queries.UPDATE_EMPLOYEE_MAIL_IDENTITY, [
        addr,
        addr,
        verify.active ? 1 : 0,
        employeeId,
        orgId,
      ]);
      if (previousVerified !== Boolean(verify.active))
        await recordEvent(
          link,
          jobId,
          verify.active
            ? "verify_after_provision"
            : "verification_reset_on_provision",
          addr,
          verify.active ? "verified" : "verification_revoked",
          actor,
          {
            message: `previous=${previousVerified ? 1 : 0}; new=${verify.active ? 1 : 0}; mailbox mapping changed; Generic-OIDC mailbox is ${verify.active ? "active" : "inactive"}.`,
          },
          mailStatus,
        );
      await link.execute(queries.UPDATE_JOB_RESULT, [
        "enabled",
        1,
        mailStatus,
        null,
        null,
        jobId,
      ]);
      await recordEvent(
        link,
        jobId,
        "create_or_reconcile",
        addr,
        "enabled",
        actor,
        {},
        mailStatus,
      );
      await link.commit();
    } catch (dbErr) {
      await link.rollback();
      throw Object.assign(
        new Error(
          "Mailbox exists in Mailcow but HRMS mapping needs reconciliation; retry this employee.",
        ),
        { code: "RECONCILIATION_REQUIRED", cause: dbErr },
      );
    } finally {
      link.release();
    }
    return {
      employeeId,
      email: addr,
      status: "Created",
      mailboxVerified: Boolean(verify.active),
      details: verify.active
        ? "Active Generic-OIDC mailbox created and mapped; official mailbox verified under the administrator-authorized provisioning policy."
        : "Generic-OIDC mailbox created and mapped, but it is inactive in Mailcow and remains unverified.",
    };
  } catch (err) {
    if (!transactionCommitted) await conn.rollback().catch(() => {});
    if (jobId && ownsJob) {
      const x = safeError(err);
      await pool
        .execute(queries.UPDATE_JOB_RESULT, [
          err.code === "RECONCILIATION_REQUIRED"
            ? "reconciliation_required"
            : "failed",
          created || mailcowPreviouslyCreated ? 1 : 0,
          mailStatus,
          x.code,
          x.message,
          jobId,
        ])
        .catch(() => {});
      await recordEvent(
        pool,
        jobId,
        "provision",
        email,
        err.code === "RECONCILIATION_REQUIRED"
          ? "reconciliation_required"
          : "failed",
        actor,
        x,
        mailStatus,
      ).catch(() => {});
    }
    throw err;
  } finally {
    if (!connReleased) conn.release();
  }
}
async function provisionBatch(orgId, items, actor) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50)
    throw Object.assign(new Error("Select between 1 and 50 employees."), {
      status: 400,
    });
  const seen = new Set();
  for (const i of items) {
    const e = String(i.email || "").toLowerCase();
    if (seen.has(e))
      throw Object.assign(new Error("Selected addresses contain duplicates."), {
        status: 400,
        code: "DUPLICATE_EMAIL",
      });
    seen.add(e);
  }
  const results = [];
  for (let i = 0; i < items.length; i += 3) {
    const batch = items.slice(i, i + 3);
    const part = await Promise.all(
      batch.map(async (item) => {
        try {
          return await provisionOne(orgId, item.employeeId, item.email, actor);
        } catch (e) {
          return {
            employeeId: item.employeeId,
            email: item.email,
            status:
              e.code === "RECONCILIATION_REQUIRED"
                ? "Reconciliation required"
                : e.code === "MAILBOX_CONFLICT" || e.code === "EMAIL_CONFLICT"
                  ? "Conflict"
                  : "Failed",
            details: safeError(e).message,
          };
        }
      }),
    );
    results.push(...part);
  }
  return results;
}
async function history(pool, employeeId, orgId) {
  const [[employeeRows], [jobRows]] = await Promise.all([
    pool.execute(queries.GET_EMPLOYEE, [employeeId, orgId]),
    pool.execute(queries.GET_JOB_FOR_EMPLOYEE, [employeeId]),
  ]);
  if (!employeeRows.length)
    throw Object.assign(
      new Error("Employee was not found in this organization."),
      { status: 404, code: "EMPLOYEE_NOT_FOUND" },
    );
  const [events] = await pool.execute(queries.LIST_PROVISIONING_EVENTS, [
    employeeId,
  ]);
  return { job: jobRows[0] || null, events };
}

async function updateProposedEmail(orgId, employeeId, inputEmail, actor) {
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[employees]] = await Promise.all([
      conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [employeeId, orgId]),
    ]);
    const employee = employees[0];
    if (
      !employee ||
      employee.status !== "Active" ||
      Number(employee.mail_enabled) ||
      employee.mailbox_email
    ) {
      throw Object.assign(
        new Error(
          "Only an active, unmapped employee can have a proposed address edited.",
        ),
        { status: 409, code: "EMPLOYEE_NOT_EDITABLE" },
      );
    }
    const email = String(inputEmail || "")
      .trim()
      .toLowerCase();
    if (!isValidMailboxAddress(email))
      throw Object.assign(new Error("Enter a valid mailbox address."), {
        status: 400,
        code: "INVALID_EMAIL",
      });
    const cfg = await settings(conn, orgId);
    if (!cfg?.mail_domain || !email.endsWith(`@${cfg.mail_domain}`))
      throw Object.assign(
        new Error(
          "Address must use the organization’s configured mail domain.",
        ),
        { status: 400, code: "DOMAIN_MISMATCH" },
      );
    const [owners] = await conn.execute(queries.FIND_EMAIL_OWNER, [
      orgId,
      employeeId,
      email,
      email,
      employeeId,
      email,
    ]);
    const [proposals] = await conn.execute(queries.FIND_PROPOSED_EMAIL_OWNER, [
      employeeId,
      email,
    ]);
    if (owners.length || proposals.length)
      throw Object.assign(
        new Error(
          "That address is already assigned or proposed for another employee.",
        ),
        { status: 409, code: "EMAIL_CONFLICT" },
      );
    const existingMailboxes = await api().getMailboxes();
    if (existingMailboxes.some((mailbox) => mailbox.email === email))
      throw Object.assign(
        new Error(
          "That address already exists in Mailcow. Review it as a conflict; it was not adopted.",
        ),
        { status: 409, code: "MAILBOX_CONFLICT" },
      );
    await conn.execute(queries.CREATE_JOB_IF_MISSING, [
      employeeId,
      email,
      employee.email,
      actor,
    ]);
    const [[jobs]] = await conn.execute(queries.GET_JOB_FOR_EMPLOYEE, [
      employeeId,
    ]);
    if (
      !jobs ||
      jobs.mailcow_created ||
      !["queued", "failed", "cancelled"].includes(jobs.status)
    )
      throw Object.assign(
        new Error(
          "This provisioning request cannot be edited in its current state.",
        ),
        { status: 409, code: "JOB_NOT_EDITABLE" },
      );
    await conn.execute(queries.UPDATE_PROPOSED_EMAIL, [
      email,
      actor,
      employeeId,
    ]);
    await recordEvent(
      conn,
      jobs.id,
      "edit_proposed_email",
      email,
      "queued",
      actor,
      { message: "Proposed address updated; mailbox was not changed." },
    );
    await conn.commit();
    return { employeeId, proposedEmail: email, status: "queued" };
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}

async function cancelPending(orgId, employeeId, actor) {
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[employeeRows], [jobRows]] = await Promise.all([
      conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [employeeId, orgId]),
      conn.execute(queries.GET_JOB_FOR_EMPLOYEE, [employeeId]),
    ]);
    const job = jobRows[0];
    if (!employeeRows.length)
      throw Object.assign(
        new Error("Employee was not found in this organization."),
        { status: 404, code: "EMPLOYEE_NOT_FOUND" },
      );
    if (
      !job ||
      job.mailcow_created ||
      !["queued", "failed"].includes(job.status)
    )
      throw Object.assign(
        new Error(
          "Only queued or failed provisioning with no Mailcow mailbox can be cancelled.",
        ),
        { status: 409, code: "JOB_NOT_CANCELLABLE" },
      );
    await conn.execute(queries.CANCEL_PENDING_JOB, [employeeId]);
    await recordEvent(
      conn,
      job.id,
      "cancel_pending",
      job.requested_email,
      "cancelled",
      actor,
      { message: "Pending provisioning cancelled; no mailbox was deleted." },
    );
    await conn.commit();
    return { employeeId, status: "cancelled", mailboxDeleted: false };
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}

async function unlinkMailbox(orgId, employeeId, actor) {
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[employeeRows], [jobRows]] = await Promise.all([
      conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [employeeId, orgId]),
      conn.execute(queries.GET_JOB_FOR_EMPLOYEE, [employeeId]),
    ]);
    const employee = employeeRows[0];
    const job = jobRows[0];
    if (!employee)
      throw Object.assign(
        new Error("Employee was not found in this organization."),
        { status: 404, code: "EMPLOYEE_NOT_FOUND" },
      );
    if (
      !Number(employee.mail_enabled) ||
      !employee.mailbox_email ||
      !job ||
      !job.mailcow_created ||
      !["enabled", "unlinked"].includes(job.status)
    )
      throw Object.assign(
        new Error(
          "This employee does not have a linked, provisioned mailbox to unlink.",
        ),
        { status: 409, code: "MAILBOX_NOT_LINKED" },
      );
    await conn.execute(queries.DISABLE_EMPLOYEE_MAIL, [employeeId, orgId]);
    await conn.execute(queries.MARK_JOB_UNLINKED, [employeeId]);
    await recordEvent(
      conn,
      job.id,
      "unlink_access",
      job.requested_email,
      "unlinked",
      actor,
      {
        message:
          "PulseWork Mail access disabled. Mailcow mailbox and identity data were retained.",
      },
    );
    await conn.commit();
    return {
      employeeId,
      status: "unlinked",
      mailboxDeleted: false,
      pulseworkAccessEnabled: false,
    };
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}

async function setMailboxVerification(
  orgId,
  employeeId,
  verified,
  reason,
  actor,
) {
  if (typeof verified !== "boolean")
    throw Object.assign(
      new Error("Verification state must be true or false."),
      { status: 400, code: "INVALID_VERIFICATION_STATE" },
    );
  const safeReason = String(reason || "")
    .trim()
    .slice(0, 450);
  if (safeReason.length < 8)
    throw Object.assign(
      new Error(
        "Enter a reason of at least 8 characters for the verification change.",
      ),
      { status: 400, code: "VERIFICATION_REASON_REQUIRED" },
    );
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [employeeRows] = await conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [
      employeeId,
      orgId,
    ]);
    const employee = employeeRows[0];
    if (!employee || employee.status !== "Active" || !employee.mailbox_email)
      throw Object.assign(
        new Error("An active employee mailbox mapping is required."),
        { status: 409, code: "MAILBOX_MAPPING_REQUIRED" },
      );
    const [jobRows] = await conn.execute(queries.GET_JOB_FOR_EMPLOYEE, [
      employeeId,
    ]);
    const job = jobRows[0];
    const address = String(employee.mailbox_email).trim().toLowerCase();
    if (
      !job ||
      !job.mailcow_created ||
      !["enabled", "unlinked"].includes(job.status) ||
      String(job.requested_email).toLowerCase() !== address ||
      String(employee.email || "").toLowerCase() !== address
    ) {
      throw Object.assign(
        new Error(
          "The official email, HRMS mailbox mapping, and completed provisioning record do not match.",
        ),
        { status: 409, code: "MAILBOX_MAPPING_MISMATCH" },
      );
    }
    const previous = Number(employee.mailbox_email_verified) === 1;
    if (verified && !previous) {
      const mailbox = (await api().getMailboxes()).find(
        (item) => item.email === address,
      );
      if (!mailbox || !mailbox.active || mailbox.authsource !== "generic-oidc")
        throw Object.assign(
          new Error(
            "Mailcow must contain an active Generic-OIDC mailbox for this exact address before verification.",
          ),
          { status: 409, code: "MAILBOX_NOT_VERIFIABLE" },
        );
    }
    if (previous !== verified) {
      await conn.execute(queries.SET_EMPLOYEE_MAIL_VERIFICATION, [
        verified ? 1 : 0,
        employeeId,
        orgId,
        address,
      ]);
      await recordEvent(
        conn,
        job.id,
        verified ? "verify_mailbox" : "revoke_mailbox_verification",
        address,
        verified ? "verified" : "verification_revoked",
        actor,
        {
          message: `previous=${previous ? 1 : 0}; new=${verified ? 1 : 0}; reason=${safeReason}`,
        },
      );
    }
    await conn.commit();
    return {
      employeeId,
      mailboxEmail: address,
      previousVerified: previous,
      mailboxVerified: verified,
      pulseworkAccessLinked: Number(employee.mail_enabled) === 1,
    };
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}

async function linkMailbox(orgId, employeeId, actor) {
  const pool = await getTenantPoolByOrgId(orgId);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [employeeRows] = await conn.execute(queries.GET_EMPLOYEE_FOR_UPDATE, [
      employeeId,
      orgId,
    ]);
    const employee = employeeRows[0];
    if (!employee || employee.status !== "Active")
      throw Object.assign(
        new Error("Active employee was not found in this organization."),
        { status: 404, code: "EMPLOYEE_NOT_FOUND" },
      );
    if (Number(employee.mail_enabled) === 1) {
      await conn.commit();
      return { employeeId, linked: true, alreadyLinked: true };
    }
    const [jobRows] = await conn.execute(queries.GET_JOB_FOR_EMPLOYEE, [
      employeeId,
    ]);
    const job = jobRows[0];
    const address = String(employee.mailbox_email || "")
      .trim()
      .toLowerCase();
    if (
      !address ||
      Number(employee.mailbox_email_verified) !== 1 ||
      !employee.mail_oidc_sub ||
      String(employee.email || "").toLowerCase() !== address ||
      !job ||
      !job.mailcow_created ||
      job.status !== "unlinked" ||
      String(job.requested_email).toLowerCase() !== address
    ) {
      throw Object.assign(
        new Error(
          "Re-linking requires the same verified official mailbox, stable OIDC subject, and retained completed provisioning record.",
        ),
        { status: 409, code: "MAILBOX_RECONCILIATION_REQUIRED" },
      );
    }
    const mailbox = (await api().getMailboxes()).find(
      (item) => item.email === address,
    );
    if (!mailbox || !mailbox.active || mailbox.authsource !== "generic-oidc")
      throw Object.assign(
        new Error(
          "The original active Generic-OIDC Mailcow mailbox was not found. Reconciliation is required; no mailbox was created.",
        ),
        { status: 409, code: "MAILBOX_NOT_LINKABLE" },
      );
    const [update] = await conn.execute(queries.LINK_EMPLOYEE_MAIL, [
      employeeId,
      orgId,
      address,
    ]);
    if (!update.affectedRows)
      throw Object.assign(
        new Error(
          "PulseWork Mail access could not be restored; refresh the employee record and retry.",
        ),
        { status: 409, code: "MAIL_LINK_FAILED" },
      );
    await conn.execute(queries.ENABLE_PROVISIONING_JOB, [employeeId]);
    await recordEvent(
      conn,
      job.id,
      "relink_access",
      address,
      "enabled",
      actor,
      {
        message:
          "Existing active Generic-OIDC mailbox reused; employee mailbox mapping and OIDC subject preserved.",
      },
    );
    await conn.commit();
    return {
      employeeId,
      mailboxEmail: address,
      linked: true,
      mailboxCreated: false,
    };
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}
async function autoProvisionEmployee(orgId, employeeId, actor = null) {
  const pool = await getTenantPoolByOrgId(orgId);
  const cfg = await settings(pool, orgId);
  if (!cfg?.auto_provision_enabled || !cfg.mail_domain)
    return { status: "disabled" };
  const [[rows], [occupied], [aliases]] = await Promise.all([
    pool.execute(queries.GET_EMPLOYEE, [employeeId, orgId]),
    pool.execute(queries.LIST_OCCUPIED_EMAILS, [orgId]),
    pool.execute(queries.LIST_EMAIL_ALIASES),
  ]);
  const employee = rows[0];
  if (!employee || employee.status !== "Active") return { status: "skipped" };
  const used = new Set(
    [
      ...occupied.flatMap((x) => [x.email, x.mailbox_email]),
      ...aliases.map((x) => x.email),
    ]
      .filter(Boolean)
      .map((x) => String(x).toLowerCase()),
  );
  const currentOfficial = String(employee.email || "")
    .trim()
    .toLowerCase();
  const proposed = currentOfficial.endsWith(`@${cfg.mail_domain}`)
    ? currentOfficial
    : generateMailboxAddress(employee, cfg.email_format, cfg.mail_domain, used)
        .email;
  return provisionOne(orgId, employeeId, proposed, actor);
}
module.exports = {
  getDomains,
  getConnection,
  settings,
  saveSettings,
  listEmployees,
  preview,
  provisionBatch,
  history,
  updateProposedEmail,
  cancelPending,
  unlinkMailbox,
  setMailboxVerification,
  linkMailbox,
  autoProvisionEmployee,
};
