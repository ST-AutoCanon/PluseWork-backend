const db = require("../config");
const queries = require("../constants/empDetailsQueries");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const path = require("path");
const fs = require("fs");
const { sendResetEmail } = require("../utils/brevoMailer");
const { sendResetEmail: sendResetEmailMailer } = require("../utils/mailer");
const adminPool = require("../db/adminPool");
const { getTenantPool, sanitizeDbName } = require("../db/tenantPoolManager");
const {
  formatSystemAccountId,
  isSystemAccountRole,
} = require("../utils/employeeAccountIdentity");
const { generateMailboxAddress } = require("../utils/mailboxAddress");
const mailProvisioningQueries = require("../constants/mailProvisioningQueries");

function selectSendResetEmailFn(orgId) {
  if (String(orgId) === "1") return sendResetEmailMailer;
  return sendResetEmail;
}

async function getTenantPoolForOrgId(orgId) {
  if (!orgId) {
    const err = new Error("orgId required to get tenant pool");
    err.code = "ORG_REQUIRED";
    throw err;
  }
  const dbName = sanitizeDbName(`tenant_${orgId}`);
  return getTenantPool(dbName);
}

const supportAccountSchemaReady = new Map();

async function ensureSupportAccountSchema(orgId, tenantPool) {
  const key = String(orgId);
  if (!supportAccountSchemaReady.has(key)) {
    const schemaPromise = (async () => {
      const [rows] = await tenantPool.query(
        `SELECT COUNT(*) AS column_count
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'employee_professional'
           AND COLUMN_NAME = 'support_account_id'`,
      );
      if (Number(rows[0]?.column_count) === 0) {
        try {
          await tenantPool.query(
            "ALTER TABLE employee_professional ADD COLUMN support_account_id VARCHAR(20) NULL",
          );
        } catch (error) {
          if (error.code !== "ER_DUP_FIELDNAME") throw error;
        }
      }
    })().catch((error) => {
      supportAccountSchemaReady.delete(key);
      throw error;
    });
    supportAccountSchemaReady.set(key, schemaPromise);
  }
  await supportAccountSchemaReady.get(key);
}

async function validateSupportAccountId(
  conn,
  orgId,
  supportAccountId,
  employeeId,
) {
  if (!supportAccountId) return null;

  const [rows] = await conn.execute(
    `SELECT e.employee_id
     FROM employees e
     JOIN employee_professional pr ON pr.employee_id = e.employee_id
     WHERE e.employee_id = ?
       AND e.org_id = ?
       AND e.status = 'Active'
       AND LOWER(TRIM(pr.role)) = 'support'
       AND e.employee_id <> ?
     LIMIT 1`,
    [supportAccountId, orgId, employeeId || ""],
  );
  if (!rows.length) {
    const error = new Error(
      "Select an active Support account from this organization.",
    );
    error.status = 400;
    throw error;
  }
  return supportAccountId;
}

async function ensureSystemAccountSequenceTable() {
  if (!systemAccountSequenceTableReady) {
    systemAccountSequenceTableReady = adminPool
      .query(
        `
        CREATE TABLE IF NOT EXISTS organization_system_account_sequences (
          org_id INT UNSIGNED NOT NULL PRIMARY KEY,
          sequence_value INT UNSIGNED NOT NULL DEFAULT 0,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB
      `,
      )
      .catch((error) => {
        systemAccountSequenceTableReady = null;
        throw error;
      });
  }

  await systemAccountSequenceTableReady;
}

async function getNextSystemAccountSequence(orgId) {
  await ensureSystemAccountSequenceTable();

  const conn = await db.getConnection();
  try {
    await conn.execute(
      `INSERT IGNORE INTO organization_system_account_sequences
        (org_id, sequence_value) VALUES (?, 0)`,
      [orgId],
    );
    await conn.execute(
      `UPDATE organization_system_account_sequences
       SET sequence_value = LAST_INSERT_ID(sequence_value + 1)
       WHERE org_id = ?`,
      [orgId],
    );

    const [rows] = await conn.query("SELECT LAST_INSERT_ID() AS sequence");
    return Number(rows[0]?.sequence);
  } finally {
    conn.release();
  }
}

const BASE_UPLOADS = path.join(__dirname, "../../../EmployeeDetails");

function tryParseJSON(val) {
  if (val == null) return val;
  if (typeof val !== "string") return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

function normalizeToStringArray(input) {
  if (input == null) return [];

  if (Array.isArray(input)) {
    const out = [];
    for (const item of input) {
      const nested = normalizeToStringArray(item);
      for (const v of nested) if (v) out.push(v);
    }
    return Array.from(new Set(out));
  }

  if (typeof input === "object") {
    try {
      return normalizeToStringArray(JSON.stringify(input));
    } catch {
      return [];
    }
  }

  const s = String(input).trim();
  if (!s) return [];

  if (s.startsWith("[") && s.endsWith("]")) {
    try {
      const parsed = JSON.parse(s);
      return normalizeToStringArray(parsed);
    } catch {}
  }

  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    try {
      const parsed = JSON.parse(s);
      return normalizeToStringArray(parsed);
    } catch {}
  }

  if (s.includes(",")) {
    const parts = s
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    return normalizeToStringArray(parts);
  }

  return [s];
}

function arrayToJsonOrNull(val) {
  const arr = normalizeToStringArray(val);
  if (!arr || !arr.length) return null;
  return JSON.stringify(arr);
}

function ensureArrayField(raw) {
  return normalizeToStringArray(raw);
}

function webUrlToFullPath(webUrl) {
  if (!webUrl) return null;
  const clean = String(webUrl).split("?")[0];
  const rel = clean.replace(/^\/?EmployeeDetails[\\/]/, "");
  return path.join(BASE_UPLOADS, rel);
}

function deleteFilesByUrlsMixed(val) {
  const arr = normalizeToStringArray(val);
  for (const url of arr) {
    try {
      const full = webUrlToFullPath(url);
      if (full && fs.existsSync(full)) {
        fs.unlinkSync(full);
      } else {
      }
    } catch (e) {
      console.warn(
        "[file-delete] failed for",
        url,
        e && e.message ? e.message : e,
      );
    }
  }
}

function normalizeOrgId(data) {
  if (!data) return null;
  const val =
    data.org_id ||
    data.orgId ||
    data.organization_id ||
    data.organizationId ||
    null;
  if (val) {
    data.org_id = String(val);
    data.orgId = String(val);
    data.organization_id = String(val);
  }
  return data.org_id || null;
}

const PAD_DIGITS = 6;
let systemAccountSequenceTableReady;

async function resolveWorkLocation(conn, orgId, workLocationId, detail) {
  if (!workLocationId) {
    return {
      id: null,
      detail: null,
    };
  }

  const [rows] = await conn.execute(queries.GET_WORK_LOCATION_BY_ID, [
    workLocationId,
    orgId,
  ]);

  if (!rows.length) {
    throw new Error("Invalid work location selected.");
  }

  const location = rows[0];
  const cleanedDetail = detail != null ? String(detail).trim() : "";

  if (Number(location.requires_where) === 1 && !cleanedDetail) {
    throw new Error(
      `Please specify where for work location "${location.name}".`,
    );
  }

  return {
    id: location.id,
    detail: Number(location.requires_where) === 1 ? cleanedDetail : null,
  };
}

async function addFullEmployeeUsingConnection(conn, data, options = {}) {
  const resolvedOrg = data.org_id || data.orgId || data.organization_id || null;
  if (!resolvedOrg) throw new Error("org_id required for employee creation");

  const supportAccountId = await validateSupportAccountId(
    conn,
    resolvedOrg,
    String(data.support_account_id || "").trim(),
    null,
  );

  let org = null;
  let employeeId;
  let suffix;
  let orgName = null;

  if (options && options.skipOrgLookup) {
    if (!options.providedEmployeeId || options.providedSuffix == null) {
      throw new Error(
        "skipOrgLookup requires providedEmployeeId and providedSuffix",
      );
    }
    employeeId = options.providedEmployeeId;
    suffix = options.providedSuffix;
    orgName = options.providedOrgName || null;
  } else {
    const [orgRows] = await db.execute(queries.SELECT_ORG_FOR_UPDATE, [
      resolvedOrg,
    ]);
    org = orgRows && orgRows[0] ? orgRows[0] : null;
    if (!org) throw new Error("Organization not found");

    orgName = org?.Name || org?.name || null;
    const isSystemAccount = isSystemAccountRole(data.role);

    if (
      !isSystemAccount &&
      org.no_employees != null &&
      !options.bypassOrgLimit
    ) {
      const [countRows] = await conn.execute(
        queries.COUNT_ACTIVE_EMPLOYEES_BY_ORG,
        [resolvedOrg],
      );
      const current = Number(countRows && countRows[0] ? countRows[0].cnt : 0);
      const allowed = Number(org.no_employees);
      if (!Number.isNaN(allowed) && current >= allowed) {
        throw new Error(
          `Employee limit reached for organization (allowed: ${allowed}, current: ${current}).`,
        );
      }
    }

    const prefix = (org.employee_prefix || "").toUpperCase();
    if (!prefix) {
      throw new Error(
        "Organization employee_prefix missing; cannot generate employee_id",
      );
    }

    if (isSystemAccount) {
      const systemSequence = await getNextSystemAccountSequence(resolvedOrg);
      employeeId = formatSystemAccountId(prefix, systemSequence);
      suffix = null;
    } else {
      const newCounter = Number(org.employee_counter || 0) + 1;
      await db.execute(queries.UPDATE_ORG_COUNTER, [newCounter, resolvedOrg]);

      suffix = newCounter;
      const suffixStr = String(suffix).padStart(PAD_DIGITS, "0");
      employeeId = `${prefix}-${suffixStr}`;
    }
  }

  const personalEmail = String(data.email || "")
    .trim()
    .toLowerCase();
  let officialEmail = personalEmail;
  let officialEmailStatus = "mail_settings_unconfigured";
  try {
    const [mailSettings] = await conn.execute(
      "SELECT mail_domain, email_format FROM organization_mail_settings WHERE org_id = ? LIMIT 1",
      [resolvedOrg],
    );
    const mailConfig = mailSettings[0];
    if (mailConfig?.mail_domain) {
      const [[occupied], [aliases], [pending]] = await Promise.all([
        conn.execute(mailProvisioningQueries.LIST_OCCUPIED_EMAILS, [
          resolvedOrg,
        ]),
        conn.execute(mailProvisioningQueries.LIST_EMAIL_ALIASES),
        conn.execute(
          "SELECT requested_email FROM employee_mail_provisioning WHERE status NOT IN ('cancelled', 'unlinked')",
        ),
      ]);
      const used = new Set(
        [
          personalEmail,
          ...occupied.flatMap((row) => [row.email, row.mailbox_email]),
          ...aliases.map((row) => row.email),
          ...pending.map((row) => row.requested_email),
        ]
          .filter(Boolean)
          .map((value) => String(value).toLowerCase()),
      );
      officialEmail = generateMailboxAddress(
        {
          first_name: data.first_name,
          last_name: data.last_name,
          employee_id: employeeId,
        },
        mailConfig.email_format,
        mailConfig.mail_domain,
        used,
      ).email;
      officialEmailStatus = "assigned";
    }
  } catch (error) {
    if (error?.code !== "ER_NO_SUCH_TABLE") throw error;
    officialEmail = personalEmail;
    officialEmailStatus = "mail_settings_unavailable";
  }

  const password = crypto.randomBytes(8).toString("hex");
  const hash = await bcrypt.hash(password, 10);

  const coreParams = [
    employeeId,
    suffix,
    data.first_name,
    data.middle_name || null,
    data.last_name,
    officialEmail,
    hash,
    data.phone_number || null,
    data.dob || null,
    resolvedOrg,
  ];

  await conn.execute(queries.ADD_EMPLOYEE_CORE, coreParams);

  const eid = employeeId;

  console.debug("[addFullEmployeeUsingConnection] saving employee", {
    employeeId: eid,
    org: resolvedOrg,
  });
  console.debug("[addFullEmployeeUsingConnection] file fields", {
    photo_url: data.photo_url,
    aadhaar_doc_url: data.aadhaar_doc_url,
    pan_doc_url: data.pan_doc_url,
    passport_doc_url: data.passport_doc_url,
    driving_license_doc_url: data.driving_license_doc_url,
    voter_id_doc_url: data.voter_id_doc_url,
    spouse_gov_doc_url: data.spouse_gov_doc_url,
    father_gov_doc_url: data.father_gov_doc_url,
    mother_gov_doc_url: data.mother_gov_doc_url,
    child1_gov_doc_url: data.child1_gov_doc_url,
    resume_url: data.resume_url,
    other_docs_urls: data.other_docs_urls || data.other_docs,
  });
  const personalParams = [
    eid,
    data.address || null,
    data.father_name || null,
    data.mother_name || null,
    data.gender || null,
    data.marital_status || null,
    data.spouse_name || null,
    data.spouse_dob || null,
    arrayToJsonOrNull(data.spouse_gov_doc_url || null),
    data.marriage_date || null,
    data.aadhaar_number || null,
    arrayToJsonOrNull(data.aadhaar_doc_url || null),
    data.pan_number || null,
    arrayToJsonOrNull(data.pan_doc_url || null),
    data.passport_number || null,
    arrayToJsonOrNull(data.passport_doc_url || null),
    data.driving_license_number || null,
    arrayToJsonOrNull(data.driving_license_doc_url || null),
    data.voter_id || null,
    arrayToJsonOrNull(data.voter_id_doc_url || null),
    data.uan_number || null,
    data.pf_number || null,
    data.esi_number || null,
    arrayToJsonOrNull(data.photo_url || null),
    data.alternate_email || null,
    data.alternate_number || null,
    data.blood_group || null,
    data.emergency_contact_person || null,
    data.emergency_name || null,
    data.emergency_number || null,
    data.father_dob || null,
    arrayToJsonOrNull(data.father_gov_doc_url || null),
    data.mother_dob || null,
    arrayToJsonOrNull(data.mother_gov_doc_url || null),
    data.child1_name || null,
    data.child1_dob || null,
    arrayToJsonOrNull(data.child1_gov_doc_url || null),
    data.child2_name || null,
    data.child2_dob || null,
    arrayToJsonOrNull(data.child2_gov_doc_url || null),
    data.child3_name || null,
    data.child3_dob || null,
    arrayToJsonOrNull(data.child3_gov_doc_url || null),
  ];
  await conn.execute(queries.ADD_EMPLOYEE_PERSONAL, personalParams);

  await conn.execute(queries.ADD_EMPLOYEE_EDU, [
    eid,
    data.tenth_institution || null,
    data.tenth_year || null,
    data.tenth_board || null,
    data.tenth_score || null,
    arrayToJsonOrNull(
      data.tenth_cert_url || data.tenth_cert || data.tenth_cert_urls,
    ),
    data.twelfth_institution || null,
    data.twelfth_year || null,
    data.twelfth_board || null,
    data.twelfth_score || null,
    arrayToJsonOrNull(
      data.twelfth_cert_url || data.twelfth_cert || data.twelfth_cert_urls,
    ),
    data.ug_institution || null,
    data.ug_year || null,
    data.ug_board || null,
    data.ug_score || null,
    arrayToJsonOrNull(data.ug_cert_url || data.ug_cert || data.ug_cert_urls),
    data.pg_institution || null,
    data.pg_year || null,
    data.pg_board || null,
    data.pg_score || null,
    arrayToJsonOrNull(data.pg_cert_url || data.pg_cert || data.pg_cert_urls),
  ]);

  if (Array.isArray(data.additional_certs)) {
    for (let cert of data.additional_certs) {
      const fileUrls = cert.file_urls || cert.files || cert.file || null;
      await conn.execute(queries.ADD_EMPLOYEE_ADDITIONAL_CERT, [
        eid,
        cert.name || null,
        cert.institution || null,
        cert.year || null,
        arrayToJsonOrNull(fileUrls),
      ]);
    }
  }

  const workLocation = await resolveWorkLocation(
    conn,
    resolvedOrg,
    data.work_location_id,
    data.work_location_detail,
  );

  await conn.execute(queries.ADD_EMPLOYEE_PRO, [
    eid,
    data.employee_type || null,
    data.joining_date || null,
    data.role || null,
    data.department_id || null,
    data.sub_org_id || null,
    data.position || null,
    workLocation.id,
    workLocation.detail,
    data.supervisor_id || null,
    supportAccountId,
    data.salary || null,
    data.total_experience_months || null,
    data.total_experience_text || null,
    arrayToJsonOrNull(data.resume_url || data.resume || data.resume_urls),
  ]);

  if (data.supervisor_id) {
    await conn.execute(queries.INSERT_SUPERVISOR_ASSIGNMENT, [
      eid,
      data.supervisor_id,
      data.joining_date || new Date(),
    ]);
  }

  const otherDocsRaw = data.other_docs_urls || data.other_docs || null;
  const otherDocs = normalizeToStringArray(otherDocsRaw);
  if (otherDocs.length) {
    for (const url of otherDocs) {
      await conn.execute(queries.ADD_EMPLOYEE_OTHER_DOC, [eid, url]);
    }
  }

  const fullName = `${data.first_name || ""} ${data.last_name || ""}`.trim();
  await conn.execute(queries.ADD_EMPLOYEE_BANK, [
    eid,
    fullName,
    data.bank_name || null,
    data.account_number || null,
    data.ifsc_code || null,
    data.branch_name || null,
  ]);

  if (Array.isArray(data.experience)) {
    for (let exp of data.experience) {
      const docUrls = exp.doc_urls || exp.files || exp.doc || null;
      await conn.execute(queries.ADD_EMPLOYEE_EXP, [
        eid,
        exp.company || null,
        exp.role || null,
        exp.start_date || null,
        exp.end_date || null,
        arrayToJsonOrNull(docUrls),
      ]);
    }
  }

  return {
    employee_id: eid,
    tempPassword: password,
    orgName,
    official_email: officialEmail,
    official_email_status: officialEmailStatus,
  };
}

exports.addFullEmployee = async (data, options = {}) => {
  const isSystemAccount = isSystemAccountRole(data.role);
  const requiredFields = isSystemAccount
    ? ["first_name", "last_name", "email", "role"]
    : [
        "first_name",
        "last_name",
        "email",
        "phone_number",
        "dob",
        "role",
        "aadhaar_number",
        "pan_number",
      ];

  const missing = requiredFields.filter(
    (f) => !data[f] || String(data[f]).trim() === "",
  );

  if (!data.org_id || String(data.org_id).trim() === "") {
    missing.push("org_id");
  }

  if (missing.length > 0) {
    throw new Error(`Missing required fields: ${missing.join(", ")}`);
  }

  const tenantPool = await getTenantPoolForOrgId(data.org_id);
  await ensureSupportAccountSchema(data.org_id, tenantPool);
  const conn = await tenantPool.getConnection();
  try {
    await conn.beginTransaction();
    const res = await addFullEmployeeUsingConnection(conn, data, options);
    await conn.commit();

    try {
      const sendResetEmailFn = selectSendResetEmailFn(data.org_id);

      const resetDestination = data.email;
      const mailRes = await sendResetEmailFn(
        resetDestination,
        `${data.first_name} ${data.last_name}`,
        {
          inviterName: `${data.inviterName}` || null,
          orgName: res.orgName || null,
          platformName: "PULSEWORK",
          resetTtlHours: 72,
          loginEmail: res.official_email || data.email,
        },
      );

      if (mailRes && mailRes.resetToken) {
        try {
          const tenantConn2 = await tenantPool.getConnection();
          try {
            await tenantConn2.execute(queries.SAVE_RESET_TOKEN, [
              res.official_email || data.email,
              mailRes.resetToken,
              mailRes.tokenExpiry,
              data.org_id,
            ]);
          } finally {
            try {
              tenantConn2.release();
            } catch (e) {}
          }
        } catch (tenantSaveErr) {
          console.warn(
            "[addFullEmployee] WARNING: failed to save reset token in tenant DB:",
            tenantSaveErr && (tenantSaveErr.stack || tenantSaveErr),
          );
        }

        try {
          await db.execute(queries.SAVE_RESET_TOKEN_MASTER, [
            mailRes.resetToken,
            data.org_id,
          ]);
        } catch (masterSaveErr) {
          console.warn(
            "[addFullEmployee] WARNING: failed to save reset token in master DB:",
            masterSaveErr && (masterSaveErr.stack || masterSaveErr),
          );
        }
      }
    } catch (mailErr) {
      console.warn("[addFullEmployee] reset-email failed:", mailErr);
    }

    if (!options.deferMailProvisioning) {
      try {
        const mailProvisioning = require("./mailProvisioningService");
        await mailProvisioning.autoProvisionEmployee(
          data.org_id,
          res.employee_id,
          options.initiatedBy || null,
        );
      } catch (mailProvisioningError) {
        console.warn(
          "[addFullEmployee] automatic mailbox provisioning did not complete:",
          mailProvisioningError?.code || "PROVISIONING_FAILED",
        );
      }
    }

    return {
      employee_id: res.employee_id,
      official_email: res.official_email,
      official_email_status: res.official_email_status,
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch (rb) {
      console.error("rollback failed", rb);
    }
    throw err;
  } finally {
    try {
      conn.release();
    } catch (e) {}
  }
};

exports.editFullEmployee = async (data) => {
  normalizeOrgId(data);

  let orgId = data.org_id || data.orgId || null;
  if (!orgId) {
    const [maybe] = await db
      .execute(queries.GET_ORG_FOR_EMPLOYEE_ID, [data.employee_id])
      .catch(() => [[]]);
    if (maybe && maybe.length) {
      orgId = maybe[0].Org_id || maybe[0].org_id || null;
    }
  }

  if (!orgId) {
    throw new Error("org_id required to edit employee");
  }

  const tenantPool = await getTenantPoolForOrgId(orgId);
  await ensureSupportAccountSchema(orgId, tenantPool);
  const conn = await tenantPool.getConnection();
  try {
    await conn.beginTransaction();

    const eid = data.employee_id;

    const [existingRows] = await conn.execute(queries.GET_FULL_EMPLOYEE, [eid]);
    const existing = existingRows && existingRows[0] ? existingRows[0] : {};
    const supportAccountId = Object.prototype.hasOwnProperty.call(
      data,
      "support_account_id",
    )
      ? String(data.support_account_id || "").trim() || null
      : existing.support_account_id || null;
    await validateSupportAccountId(
      conn,
      orgId,
      supportAccountId,
      eid,
    );

    try {
      const [[mailIdentity]] = await conn.execute(
        queries.GET_EMPLOYEE_MAIL_IDENTITY,
        [eid],
      );
      const requestedEmail = Object.prototype.hasOwnProperty.call(data, "email")
        ? String(data.email || "")
            .trim()
            .toLowerCase()
        : null;
      if (
        Number(mailIdentity?.mail_enabled) === 1 &&
        requestedEmail &&
        requestedEmail !==
          String(mailIdentity.mailbox_email || "").toLowerCase()
      ) {
        throw new Error(
          "An enabled Mailcow mailbox email cannot be changed without an approved mailbox migration.",
        );
      }
    } catch (mailIdentityError) {
      if (mailIdentityError?.message?.includes("cannot be changed"))
        throw mailIdentityError;
      if (mailIdentityError?.code !== "ER_BAD_FIELD_ERROR")
        throw mailIdentityError;
    }

    const hasKey = (k) => Object.prototype.hasOwnProperty.call(data, k);

    const toUrlArray = (val) => {
      if (val == null) return [];
      if (Array.isArray(val)) return val.filter(Boolean).map(String);
      if (typeof val === "string") {
        const s = val.trim();
        if (!s) return [];
        try {
          const parsed = JSON.parse(s);
          if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
        } catch {}
        return [s];
      }
      return [String(val)];
    };

    const diffUrls = (oldVal, newVal) => {
      const oldArr = toUrlArray(oldVal);
      const newArr = toUrlArray(newVal);
      return oldArr.filter((u) => !newArr.includes(u));
    };

    const resolveFieldValue = (field, ...alts) => {
      if (hasKey(field)) return data[field];
      for (const alt of alts) {
        if (hasKey(alt)) return data[alt];
      }
      return existing[field];
    };

    const mergeExistingUrls = (existingValue, incomingValue) => {
      const existingUrls = toUrlArray(existingValue);
      const incomingUrls = toUrlArray(incomingValue);
      return Array.from(new Set([...existingUrls, ...incomingUrls]));
    };

    const uploadedFileFields = new Set(data._uploadedFileFields || []);
    const resolveDocumentUrls = (field, incomingValue) =>
      uploadedFileFields.has(field)
        ? toUrlArray(incomingValue)
        : mergeExistingUrls(existing[field], incomingValue);

    if (hasKey("resume_url") && typeof data.resume_url === "string") {
      const parsed = tryParseJSON(data.resume_url);
      if (Array.isArray(parsed)) data.resume_url = parsed;
    }
    if (
      hasKey("additional_certs") &&
      typeof data.additional_certs === "string"
    ) {
      const parsed = tryParseJSON(data.additional_certs);
      if (Array.isArray(parsed)) data.additional_certs = parsed;
    }
    if (hasKey("experience") && typeof data.experience === "string") {
      const parsed = tryParseJSON(data.experience);
      if (Array.isArray(parsed)) data.experience = parsed;
    }

    const pick = (key) => (hasKey(key) ? data[key] : existing[key]);
    const normalizeDateValue = (val) => {
      if (val == null) return null;
      const s = String(val).trim();
      return s ? s : null;
    };

    const personalFileFields = [
      "spouse_gov_doc_url",
      "aadhaar_doc_url",
      "pan_doc_url",
      "passport_doc_url",
      "driving_license_doc_url",
      "voter_id_doc_url",
      "photo_url",
      "father_gov_doc_url",
      "mother_gov_doc_url",
      "child1_gov_doc_url",
      "child2_gov_doc_url",
      "child3_gov_doc_url",
    ];

    const educationFileFields = [
      "tenth_cert_url",
      "twelfth_cert_url",
      "ug_cert_url",
      "pg_cert_url",
    ];

    for (const field of personalFileFields) {
      if (!hasKey(field)) continue;
      data[field] = resolveDocumentUrls(field, data[field]);
      const removed = diffUrls(existing[field], data[field]);
      if (removed.length) deleteFilesByUrlsMixed(removed);
    }

    for (const field of educationFileFields) {
      if (!hasKey(field)) continue;
      data[field] = resolveDocumentUrls(field, data[field]);
      const removed = diffUrls(existing[field], data[field]);
      if (removed.length) deleteFilesByUrlsMixed(removed);
    }

    const resumeValue = (() => {
      const raw = resolveFieldValue("resume_url", "resume", "resume_urls");
      const urls = toUrlArray(raw);
      return urls.length ? urls[urls.length - 1] : null;
    })();
    const resumeRemoved = diffUrls(existing.resume_url, resumeValue);
    if (resumeRemoved.length) deleteFilesByUrlsMixed(resumeRemoved);

    const otherDocsValue = resolveFieldValue("other_docs", "other_docs_urls");
    const otherDocsRemoved = diffUrls(existing.other_docs, otherDocsValue);
    if (otherDocsRemoved.length) deleteFilesByUrlsMixed(otherDocsRemoved);

    if (hasKey("additional_certs")) {
      try {
        const oldAdditional = tryParseJSON(existing.additional_certs) || [];
        const newAdditional = hasKey("additional_certs")
          ? data.additional_certs || []
          : oldAdditional;

        const newUrls = new Set(
          (newAdditional || [])
            .flatMap((cert) =>
              toUrlArray(cert && (cert.file_urls || cert.files || cert.file)),
            )
            .map(String),
        );

        if (Array.isArray(oldAdditional) && oldAdditional.length) {
          for (const cert of oldAdditional) {
            const oldUrls = toUrlArray(
              cert && (cert.file_urls || cert.files || cert.file),
            );
            const removed = oldUrls.filter((u) => !newUrls.has(u));
            if (removed.length) deleteFilesByUrlsMixed(removed);
          }
        }
      } catch (e) {
        console.warn(
          "[editFullEmployee] could not parse existing.additional_certs",
          e,
        );
      }
    }

    if (hasKey("experience")) {
      try {
        const oldExp = tryParseJSON(existing.experience) || [];
        const newExp = hasKey("experience") ? data.experience || [] : oldExp;

        const newUrls = new Set(
          (newExp || [])
            .flatMap((ex) =>
              toUrlArray(ex && (ex.doc_urls || ex.files || ex.doc)),
            )
            .map(String),
        );

        if (Array.isArray(oldExp) && oldExp.length) {
          for (const ex of oldExp) {
            const oldUrls = toUrlArray(
              ex && (ex.doc_urls || ex.files || ex.doc),
            );
            const removed = oldUrls.filter((u) => !newUrls.has(u));
            if (removed.length) deleteFilesByUrlsMixed(removed);
          }
        }
      } catch (e) {
        console.warn(
          "[editFullEmployee] could not parse existing.experience",
          e,
        );
      }
    }

    await conn.execute(queries.UPDATE_EMPLOYEE_CORE, [
      pick("first_name"),
      pick("middle_name"),
      pick("last_name"),
      pick("email"),
      pick("phone_number"),
      pick("dob"),
      eid,
    ]);

    const personalKeys = [
      "address",
      "father_name",
      "mother_name",
      "gender",
      "marital_status",
      "spouse_name",
      "spouse_dob",
      "spouse_gov_doc_url",
      "marriage_date",
      "aadhaar_number",
      "aadhaar_doc_url",
      "pan_number",
      "pan_doc_url",
      "passport_number",
      "passport_doc_url",
      "driving_license_number",
      "driving_license_doc_url",
      "voter_id",
      "voter_id_doc_url",
      "uan_number",
      "pf_number",
      "esi_number",
      "photo_url",
      "alternate_email",
      "alternate_number",
      "blood_group",
      "emergency_contact_person",
      "emergency_name",
      "emergency_number",
      "father_dob",
      "father_gov_doc_url",
      "mother_dob",
      "mother_gov_doc_url",
      "child1_name",
      "child1_dob",
      "child1_gov_doc_url",
      "child2_name",
      "child2_dob",
      "child2_gov_doc_url",
      "child3_name",
      "child3_dob",
      "child3_gov_doc_url",
    ];

    const dateFields = new Set([
      "spouse_dob",
      "marriage_date",
      "father_dob",
      "mother_dob",
      "child1_dob",
      "child2_dob",
      "child3_dob",
    ]);

    const personalFileSet = new Set(personalFileFields);

    const personalParams = personalKeys.map((k) => {
      const val = pick(k);

      if (personalFileSet.has(k)) {
        return arrayToJsonOrNull(val);
      }

      if (dateFields.has(k)) {
        return normalizeDateValue(val);
      }

      return val !== undefined && String(val).trim() !== "" ? val : null;
    });
    personalParams.push(eid);
    await conn.execute(queries.UPDATE_EMPLOYEE_PERSONAL, personalParams);

    const resolveCertValue = (dbKey, altKeys = []) => {
      const existingValue = existing[dbKey];
      for (const k of [dbKey, ...altKeys]) {
        if (hasKey(k)) return resolveDocumentUrls(dbKey, data[k]);
      }
      return existingValue;
    };

    await conn.execute(queries.UPDATE_EMPLOYEE_EDU, [
      pick("tenth_institution") || null,
      pick("tenth_year") || null,
      pick("tenth_board") || null,
      pick("tenth_score") || null,
      arrayToJsonOrNull(
        resolveCertValue("tenth_cert_url", ["tenth_cert", "tenth_cert_urls"]),
      ),
      pick("twelfth_institution") || null,
      pick("twelfth_year") || null,
      pick("twelfth_board") || null,
      pick("twelfth_score") || null,
      arrayToJsonOrNull(
        resolveCertValue("twelfth_cert_url", [
          "twelfth_cert",
          "twelfth_cert_urls",
        ]),
      ),
      pick("ug_institution") || null,
      pick("ug_year") || null,
      pick("ug_board") || null,
      pick("ug_score") || null,
      arrayToJsonOrNull(
        resolveCertValue("ug_cert_url", ["ug_cert", "ug_cert_urls"]),
      ),
      pick("pg_institution") || null,
      pick("pg_year") || null,
      pick("pg_board") || null,
      pick("pg_score") || null,
      arrayToJsonOrNull(
        resolveCertValue("pg_cert_url", ["pg_cert", "pg_cert_urls"]),
      ),
      eid,
    ]);

    if (hasKey("additional_certs")) {
      await conn.execute(queries.DELETE_EMPLOYEE_ADDITIONAL_CERTS, [eid]);
      if (
        Array.isArray(data.additional_certs) &&
        data.additional_certs.length
      ) {
        for (let cert of data.additional_certs) {
          const fileUrls = cert.file_urls || cert.files || cert.file || null;
          await conn.execute(queries.ADD_EMPLOYEE_ADDITIONAL_CERT, [
            eid,
            cert.name || null,
            cert.institution || null,
            cert.year || null,
            arrayToJsonOrNull(fileUrls),
          ]);
        }
      }
    } else {
    }

    const chosenResume = (() => {
      if (hasKey("resume_url")) return data.resume_url;
      if (hasKey("resume")) return data.resume;
      if (hasKey("resume_urls")) return data.resume_urls;
      return existing.resume_url;
    })();

    const normalizeToSingleUrl = (val) => {
      const urls = toUrlArray(val);
      if (!urls || !urls.length) return null;
      // When updating, use only the most recently provided resume.
      return urls[urls.length - 1];
    };

    const normalizedResume = normalizeToSingleUrl(chosenResume);

    const workLocation = await resolveWorkLocation(
      conn,
      orgId,
      pick("work_location_id"),
      pick("work_location_detail"),
    );

    await conn.execute(queries.UPDATE_EMPLOYEE_PRO, [
      pick("employee_type") || null,
      pick("joining_date") || null,
      pick("role"),
      pick("department_id") || null,
      pick("sub_org_id") || null,
      pick("position") || null,
      workLocation.id,
      workLocation.detail,
      pick("supervisor_id") || null,
      supportAccountId,
      pick("salary") || null,
      pick("total_experience_months") || null,
      pick("total_experience_text") || null,
      arrayToJsonOrNull(normalizedResume),
      eid,
    ]);

    if (hasKey("other_docs") || hasKey("other_docs_urls")) {
      if (queries.DELETE_EMPLOYEE_OTHER_DOCS) {
        await conn.execute(queries.DELETE_EMPLOYEE_OTHER_DOCS, [eid]);
      }
      const otherDocsRaw = hasKey("other_docs_urls")
        ? data.other_docs_urls
        : hasKey("other_docs")
          ? data.other_docs
          : null;
      const otherDocs = ensureArrayField(otherDocsRaw);
      if (otherDocs.length) {
        for (const url of otherDocs) {
          await conn.execute(queries.ADD_EMPLOYEE_OTHER_DOC, [eid, url]);
        }
      }
    } else {
    }

    const fullName = `${pick("first_name") || existing.first_name || ""} ${
      pick("last_name") || existing.last_name || ""
    }`.trim();
    await conn.execute(queries.UPDATE_EMPLOYEE_BANK, [
      fullName,
      pick("bank_name") || null,
      pick("account_number") || null,
      pick("ifsc_code") || null,
      pick("branch_name") || null,
      eid,
    ]);

    if (hasKey("experience")) {
      if (!queries.DELETE_EMPLOYEE_EXP)
        throw new Error("Missing SQL query: DELETE_EMPLOYEE_EXP");
      await conn.execute(queries.DELETE_EMPLOYEE_EXP, [eid]);

      const expList = Array.isArray(data.experience) ? data.experience : [];
      for (const exp of expList) {
        const docUrls = normalizeToStringArray(
          exp.doc_urls || exp.files || exp.doc || null,
        );
        const hasAny =
          (exp.company && String(exp.company).trim()) ||
          (exp.role && String(exp.role).trim()) ||
          (exp.start_date && String(exp.start_date).trim()) ||
          (exp.end_date && String(exp.end_date).trim()) ||
          (Array.isArray(docUrls) && docUrls.length);
        if (!hasAny) continue;
        await conn.execute(queries.ADD_EMPLOYEE_EXP, [
          eid,
          exp.company || null,
          exp.role || null,
          exp.start_date || null,
          exp.end_date || null,
          arrayToJsonOrNull(docUrls),
        ]);
      }
    } else {
    }

    const oldSupervisor = existing.supervisor_id || null;
    const newSupervisor = hasKey("supervisor_id")
      ? data.supervisor_id || null
      : oldSupervisor;

    if (oldSupervisor !== newSupervisor) {
      const today = new Date().toISOString().slice(0, 10);

      if (oldSupervisor) {
        await conn.execute(queries.UPDATE_ACTIVE_SUPERVISOR_ASSIGNMENT_END, [
          today,
          eid,
        ]);
      }

      if (newSupervisor) {
        await conn.execute(queries.INSERT_SUPERVISOR_ASSIGNMENT, [
          eid,
          newSupervisor,
          today,
        ]);
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error("[editFullEmployee] error:", err && (err.stack || err));
    throw err;
  } finally {
    try {
      conn.release();
    } catch (e) {
      console.warn("[editFullEmployee] connection release failed:", e);
    }
  }
};

exports.getFullEmployee = async (employeeId, orgId) => {
  if (!orgId) throw new Error("orgId required");

  const tenantPool = await getTenantPoolForOrgId(orgId);
  await ensureSupportAccountSchema(orgId, tenantPool);
  const [rows] = await tenantPool.query(queries.GET_FULL_EMPLOYEE, [
    employeeId,
  ]);

  if (!rows.length) throw new Error("Not found");

  const row = rows[0];

  row.additional_certs = tryParseJSON(row.additional_certs) || [];
  row.experience = tryParseJSON(row.experience) || [];

  const fileFields = [
    "tenth_cert_url",
    "twelfth_cert_url",
    "ug_cert_url",
    "pg_cert_url",
    "photo_url",
    "aadhaar_doc_url",
    "pan_doc_url",
    "passport_doc_url",
    "driving_license_doc_url",
    "voter_id_doc_url",
    "resume_url",
    "other_docs",
  ];

  for (const k of fileFields) {
    if (k in row) row[k] = ensureArrayField(row[k]);
  }

  return row;
};

exports.listSupportAccounts = async (orgId) => {
  if (!orgId) throw new Error("orgId required");
  const tenantPool = await getTenantPoolForOrgId(orgId);
  await ensureSupportAccountSchema(orgId, tenantPool);
  const [rows] = await tenantPool.execute(
    `SELECT e.employee_id, CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name) AS name, e.email
     FROM employees e
     JOIN employee_professional pr ON pr.employee_id = e.employee_id
     WHERE e.org_id = ?
       AND e.status = 'Active'
       AND LOWER(TRIM(pr.role)) = 'support'
     ORDER BY e.first_name, e.last_name, e.employee_id`,
    [orgId],
  );
  return rows;
};

exports.getAssignedSupportAccount = async (employeeId, orgId) => {
  if (!employeeId || !orgId) return null;
  const tenantPool = await getTenantPoolForOrgId(orgId);
  await ensureSupportAccountSchema(orgId, tenantPool);
  const [rows] = await tenantPool.execute(
    `SELECT
       support.employee_id,
       support.org_id AS Org_id,
       CONCAT_WS(' ', support.first_name, support.middle_name, support.last_name) AS name,
       support.email,
       support.status,
       personal.gender,
       personal.photo_url,
       professional.role,
       professional.department_id,
       department.name AS department,
       professional.joining_date
     FROM employees assigned
     JOIN employee_professional assignment
       ON assignment.employee_id = assigned.employee_id
     JOIN employees support
       ON support.employee_id = assignment.support_account_id
     JOIN employee_professional professional
       ON professional.employee_id = support.employee_id
     LEFT JOIN employee_personal personal
       ON personal.employee_id = support.employee_id
     LEFT JOIN departments department
       ON department.id = professional.department_id
     WHERE assigned.employee_id = ?
       AND assigned.org_id = ?
       AND assigned.status = 'Active'
       AND support.org_id = assigned.org_id
       AND support.status = 'Active'
       AND LOWER(TRIM(professional.role)) = 'support'
     LIMIT 1`,
    [employeeId, orgId],
  );
  return rows[0] || null;
};

exports.searchEmployees = async (search, fromDate, toDate, orgId) => {
  try {
    const tenantPool = orgId ? await getTenantPoolForOrgId(orgId) : null;
    let query = queries.GET_ALL_EMPLOYEES;
    let params = [];

    if (search) {
      query = queries.SEARCH_EMPLOYEES;
      params = [
        `%${search}%`,
        `%${search}%`,
        `%${search}%`,
        `%${search}%`,
        `%${search}%`,
      ];
    }

    function formatToMySQLDate(dateStr, isEndOfDay = false) {
      if (!dateStr) return null;
      const date = new Date(dateStr + "T00:00:00");
      if (isEndOfDay) date.setHours(23, 59, 59, 999);
      else date.setHours(0, 0, 0, 0);
      return date.toISOString().slice(0, 19).replace("T", " ");
    }

    const formattedFromDate = formatToMySQLDate(fromDate);
    const formattedToDate = formatToMySQLDate(toDate, true);

    if (orgId) {
      params.push(orgId);
    } else {
    }

    const dateClauses = [];
    if (formattedFromDate && formattedToDate) {
      dateClauses.push("pr.joining_date BETWEEN ? AND ?");
    } else if (formattedFromDate) {
      dateClauses.push("pr.joining_date >= ?");
    } else if (formattedToDate) {
      dateClauses.push("pr.joining_date <= ?");
    }

    if (formattedFromDate && formattedToDate) {
      params.push(formattedFromDate, formattedToDate);
    } else if (formattedFromDate) {
      params.push(formattedFromDate);
    } else if (formattedToDate) {
      params.push(formattedToDate);
    }

    if (dateClauses.length > 0) {
      const dateSql = " AND " + dateClauses.join(" AND ");
      const orderByIndex = query.toUpperCase().lastIndexOf("ORDER BY");
      if (orderByIndex !== -1) {
        query =
          query.slice(0, orderByIndex) +
          dateSql +
          " " +
          query.slice(orderByIndex);
      } else {
        query = query + dateSql;
      }
    }

    const executor = tenantPool || db;
    const [rows] = (await executor.execute)
      ? await executor.execute(query, params)
      : await executor.query(query, params);
    return rows;
  } catch (error) {
    console.error("❌ Error fetching employees from database:", error);
    throw new Error("Error fetching employees from database");
  }
};

exports.deactivateEmployee = async (employeeId, orgId) => {
  if (!orgId) throw new Error("orgId required");

  const tenantPool = await getTenantPoolForOrgId(orgId);
  const [result] = await tenantPool.execute(queries.UPDATE_EMPLOYEE_STATUS, [
    employeeId,
  ]);

  if (!result.affectedRows) {
    throw new Error("Employee not found or already deactivated");
  }

  return { message: "Employee deactivated successfully" };
};

exports.getEmployee = async (employeeId) => {
  try {
    const [rows] = await db.execute(queries.GET_EMPLOYEE, [employeeId]);

    if (rows.length === 0) {
      throw new Error("Employee not found");
    }

    return rows[0];
  } catch (error) {
    console.error("Error in getEmployee:", error.message);
    throw error;
  }
};

exports.getUserRoles = async (orgId) => {
  if (orgId) {
    const tenantPool = await getTenantPoolForOrgId(orgId);
    const [rows] = await tenantPool.query(queries.GET_USER_ROLES);
    return rows;
  }
  const [rows] = await db.execute(queries.GET_USER_ROLES);
  return rows;
};

exports.getPositions = async (role) => {
  if (!role) return [];

  try {
    const params = [role, role, role, role, role, role, role];
    const [rows] = await db.execute(
      queries.GET_POSITIONS_BY_ROLE_AND_DEPT,
      params,
    );
    return rows.map((r) => r.name);
  } catch (err) {
    console.error("[getPositions] error:", err && (err.stack || err));
    throw err;
  }
};

exports.getSupervisorsByPosition = async (position, departmentId, orgId) => {
  if (!orgId) throw new Error("orgId required");

  const tenantPool = await getTenantPoolForOrgId(orgId);

  // 1) Fetch rule from DB
  const [ruleRows] = await tenantPool.execute(
    queries.GET_SUPERVISOR_ASSIGNMENT_RULE,
    [orgId, departmentId || null],
  );

  const rule = ruleRows?.[0] || {
    rank_mode: "TOP_N",
    above_rank_count: 3,
    department_scope: "SAME_DEPARTMENT",
  };

  // 2) Get current position rank
  const [rankRows] = await tenantPool.execute(queries.GET_POSITION_RANK, [
    position,
  ]);

  const currentRank = rankRows?.[0]?.rank;
  if (!currentRank) return [];

  // 3) Calculate rank window dynamically
  const minRank =
    rule.rank_mode === "ALL_ABOVE"
      ? 1
      : Math.max(1, currentRank - Number(rule.above_rank_count || 3));

  const maxRank = currentRank - 1;

  if (minRank > maxRank) return [];

  // 4) Build query dynamically
  let sql = `
    SELECT
      e.employee_id,
      CONCAT(e.first_name, ' ', e.last_name) AS name,
      p.position,
      p.department_id,
      pos.\`rank\`,
      d.name AS department
    FROM employees e
    JOIN employee_professional p USING (employee_id)
    JOIN positions pos
      ON pos.name = p.position
    LEFT JOIN departments d ON p.department_id = d.id
    WHERE pos.\`rank\` BETWEEN ? AND ?
      AND e.status = 'Active'
      AND e.org_id = ?
  `;

  const params = [minRank, maxRank, orgId];

  if (rule.department_scope === "SAME_DEPARTMENT") {
    sql += ` AND p.department_id = ? `;
    params.push(departmentId);
  }

  sql += ` ORDER BY pos.\`rank\` DESC`;

  const [rows] = await tenantPool.execute(sql, params);
  return rows;
};

exports.getSupervisorHistory = async (employeeId, orgId) => {
  if (!orgId) throw new Error("orgId required");
  const tenantPool = await getTenantPoolForOrgId(orgId);
  const [rows] = await tenantPool.execute(queries.GET_SUPERVISOR_HISTORY, [
    employeeId,
  ]);
  return rows;
};

exports.addFullEmployeeUsingConnection = addFullEmployeeUsingConnection;

async function sendResetEmailAndSave(email, name, opts = {}, saveConn = null) {
  if (!email) {
    throw new Error("email required to send reset email");
  }

  const providedOrgId = opts.orgId || opts.org_id || null;
  const sendFn = selectSendResetEmailFn(providedOrgId);

  try {
    const mailRes = await sendFn(email, name, opts);

    if (mailRes && mailRes.resetToken) {
      const token = mailRes.resetToken;
      const expiry = mailRes.tokenExpiry || null;

      try {
        if (saveConn && typeof saveConn.execute === "function") {
          await saveConn.execute(queries.SAVE_RESET_TOKEN, [
            opts.loginEmail || email,
            token,
            expiry,
            providedOrgId,
          ]);
        } else if (providedOrgId) {
          const tenantPool = await getTenantPoolForOrgId(providedOrgId);
          const tenantConn = await tenantPool.getConnection();
          try {
            await tenantConn.execute(queries.SAVE_RESET_TOKEN, [
              opts.loginEmail || email,
              token,
              expiry,
              providedOrgId,
            ]);
          } finally {
            try {
              tenantConn.release();
            } catch (e) {}
          }
        } else {
          console.warn(
            "[sendResetEmailAndSave] orgId not provided and no saveConn - skipping tenant password_resets save",
          );
        }
      } catch (saveErr) {
        console.warn(
          "[sendResetEmailAndSave] WARNING: failed to save reset token in tenant DB:",
          saveErr && (saveErr.stack || saveErr),
        );
      }

      try {
        await db.execute(queries.SAVE_RESET_TOKEN_MASTER, [
          token,
          providedOrgId,
        ]);
      } catch (masterSaveErr) {
        console.warn(
          "[sendResetEmailAndSave] WARNING: failed to save reset token in master DB:",
          masterSaveErr && (masterSaveErr.stack || masterSaveErr),
        );
      }
    } else {
      console.warn(
        "[sendResetEmailAndSave] Warning: sendResetEmail did not return resetToken",
        { email, mailRes },
      );
    }

    return mailRes;
  } catch (err) {
    console.warn("[sendResetEmailAndSave] sendResetEmail failed:", err);
    throw err;
  }
}

exports.getWorkLocations = async (orgId) => {
  if (!orgId) {
    throw new Error("orgId required");
  }

  const tenantPool = await getTenantPoolForOrgId(orgId);

  const [rows] = await tenantPool.execute(queries.GET_WORK_LOCATIONS, [orgId]);

  return rows;
};

exports.sendResetEmailAndSave = sendResetEmailAndSave;
