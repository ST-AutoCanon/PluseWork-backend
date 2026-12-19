const ExcelJS = require("exceljs");
const moment = require("moment-timezone");
const db = require("../config");
const { transporter } = require("./email");
const { getTenantPoolByOrgId } = require("../db/tenantPoolManager");
const { runWithOrgId } = require("../utils/requestContext");
const reportHandlers = require("../handlers/reportsHandlerIndex");
const employeeReportHandler = require("../handlers/reportEmployeesHandler");
const reportService = require("./reportIndex");
const reportRenders = require("./reportRenders");

const TIMEZONE = "Asia/Kolkata";
const initializedPools = new WeakSet();
const REPORT_HANDLERS = {
  attendance: reportHandlers.downloadAttendanceReport,
  leaves: reportHandlers.downloadLeavesReport,
  reimbursements: reportHandlers.downloadReimbursementsReport,
  employees: employeeReportHandler.downloadEmployeesReport,
  vendors: reportHandlers.downloadVendorsReport,
  assets: reportHandlers.downloadAssetsReport,
  recruitment: reportHandlers.downloadRecruitmentReport,
  attendance_regularisation: reportHandlers.downloadRegularisationReport,
  tasks_supervisor: reportHandlers.downloadTasksSupervisorReport,
  tasks_employee: reportHandlers.downloadTasksEmployeeReport,
};

async function getPool(orgId) {
  if (!orgId) throw new Error("Organization is required");
  const pool = await getTenantPoolByOrgId(orgId);
  if (!initializedPools.has(pool)) {
    await pool.query(`
    CREATE TABLE IF NOT EXISTS email_report_schedules (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      config_json JSON NOT NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      occurrences_sent INT NOT NULL DEFAULT 0,
      last_run_key VARCHAR(16) NULL,
      created_by VARCHAR(100) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS email_report_groups (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        emails JSON NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_email_report_group_name (name)
      )
    `);
    initializedPools.add(pool);
  }
  return pool;
}

function normalizeConfig(payload = {}) {
  const reportType = String(payload.reportType || "");
  const isCustomReport = reportType === "custom_all";
  if (!REPORT_HANDLERS[reportType] && !isCustomReport) {
    throw new Error("Unsupported report type");
  }
  const rawSources = Array.isArray(payload.reportSources)
    ? payload.reportSources
    : payload.reportFieldsByType &&
        typeof payload.reportFieldsByType === "object"
      ? Object.entries(payload.reportFieldsByType).map(
          ([type, sourceFields]) => ({
            reportType: type,
            fields: sourceFields,
          }),
        )
      : [];
  const reportSources = isCustomReport
    ? rawSources
        .filter(
          (source) =>
            REPORT_HANDLERS[source.reportType] && Array.isArray(source.fields),
        )
        .map((source) => ({
          reportType: source.reportType,
          reportLabel: String(source.reportLabel || source.reportType),
          fields: [
            ...new Set(
              source.fields
                .map(String)
                .filter((field) => /^[\w]+$/.test(field)),
            ),
          ],
        }))
        .filter((source) => source.fields.length)
    : [];
  const fields = isCustomReport
    ? [...new Set(reportSources.flatMap((source) => source.fields))].slice(
        0,
        250,
      )
    : Array.isArray(payload.fields)
      ? [
          ...new Set(
            payload.fields.map(String).filter((field) => /^[\w]+$/.test(field)),
          ),
        ].slice(0, 100)
      : [];
  if (!fields.length) throw new Error("Select at least one report field");
  if (isCustomReport && !reportSources.length) {
    throw new Error("Select fields from at least one report type");
  }
  const rawFrequency = String(payload.frequency || "Weekly")
    .trim()
    .toLowerCase();
  const frequencyAliases = {
    "every 6 months": "six_months",
    "six months": "six_months",
    yearly: "yearly",
  };
  const frequency = frequencyAliases[rawFrequency] || rawFrequency;
  if (
    ![
      "daily",
      "weekly",
      "fortnightly",
      "monthly",
      "quarterly",
      "six_months",
      "yearly",
    ].includes(frequency)
  ) {
    throw new Error("Unsupported schedule frequency");
  }
  const defaultRepeatEvery =
    {
      fortnightly: 2,
      quarterly: 3,
      six_months: 6,
      yearly: 12,
    }[frequency] || 1;
  const maxRepeatEvery =
    frequency === "daily"
      ? 62
      : frequency === "weekly"
        ? 8
        : defaultRepeatEvery;
  const requestedRepeatEvery =
    Number(payload.repeatEvery) || defaultRepeatEvery;
  if (requestedRepeatEvery > maxRepeatEvery) {
    throw new Error(
      `Repeat interval cannot exceed ${maxRepeatEvery} for ${frequency} reports`,
    );
  }
  const repeatEvery = Math.max(1, requestedRepeatEvery);
  const rawReportPeriod = String(payload.reportPeriod || frequency)
    .trim()
    .toLowerCase();
  const reportPeriodAliases = {
    "every 6 months": "six_months",
    "six months": "six_months",
    yearly: "yearly",
  };
  const reportPeriod = reportPeriodAliases[rawReportPeriod] || rawReportPeriod;
  if (
    ![
      "daily",
      "weekly",
      "fortnightly",
      "monthly",
      "quarterly",
      "six_months",
      "yearly",
    ].includes(reportPeriod)
  ) {
    throw new Error("Unsupported report data period");
  }
  const validWeekdays = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];
  const repeatOn = Array.isArray(payload.repeatOn)
    ? [
        ...new Set(
          payload.repeatOn.filter((day) => validWeekdays.includes(day)),
        ),
      ]
    : validWeekdays.includes(payload.repeatOn)
      ? [payload.repeatOn]
      : ["Monday"];
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(payload.time)
    ? payload.time
    : "09:00";
  const startDate = moment(payload.startDate, "YYYY-MM-DD", true).isValid()
    ? payload.startDate
    : moment().tz(TIMEZONE).format("YYYY-MM-DD");
  const endDate = moment(payload.endDate, "YYYY-MM-DD", true).isValid()
    ? payload.endDate
    : null;
  const reportStartDate = moment(
    payload.reportStartDate,
    "YYYY-MM-DD",
    true,
  ).isValid()
    ? payload.reportStartDate
    : null;
  const reportEndDate = moment(
    payload.reportEndDate,
    "YYYY-MM-DD",
    true,
  ).isValid()
    ? payload.reportEndDate
    : null;
  if (reportStartDate && reportEndDate && reportEndDate < reportStartDate) {
    throw new Error("Report period end must be on or after the start date");
  }
  const recipients = Array.isArray(payload.recipients)
    ? [
        ...new Set(
          payload.recipients.map((item) => String(item).trim()).filter(Boolean),
        ),
      ]
    : [];
  const cc = Array.isArray(payload.cc)
    ? [
        ...new Set(
          payload.cc.map((item) => String(item).trim()).filter(Boolean),
        ),
      ]
    : [];
  const bcc = Array.isArray(payload.bcc)
    ? [
        ...new Set(
          payload.bcc.map((item) => String(item).trim()).filter(Boolean),
        ),
      ]
    : [];
  const recipientType = String(payload.recipientType || "specific");
  const attachmentFormat = payload.attachmentFormat === "pdf" ? "pdf" : "excel";
  if (
    !["specific", "projects", "groups", "departments", "all"].includes(
      recipientType,
    )
  ) {
    throw new Error("Unsupported recipient type");
  }
  return {
    reportType,
    categoryId: String(payload.categoryId || ""),
    fields,
    reportSources,
    scope: String(payload.scope || "all"),
    projects: Array.isArray(payload.projects)
      ? payload.projects.map(String)
      : [],
    groupIds: Array.isArray(payload.groupIds)
      ? [...new Set(payload.groupIds.map(String))]
      : [],
    departments: Array.isArray(payload.departments)
      ? payload.departments.map(String)
      : [],
    reportDepartments: Array.isArray(payload.reportDepartments)
      ? payload.reportDepartments.map(String)
      : [],
    recipientType,
    attachmentFormat,
    recipients,
    cc,
    bcc,
    subject: String(payload.subject || "Report email").slice(0, 250),
    body: String(
      payload.body || "Please find the requested report attached.",
    ).slice(0, 10000),
    frequency,
    reportPeriod,
    repeatEvery,
    repeatOn,
    dayOfMonth: Math.max(
      1,
      Math.min(31, Number(payload.dayOfMonth) || moment(startDate).date()),
    ),
    time,
    startDate,
    endDate,
    reportStartDate,
    reportEndDate,
    noEndDate: payload.noEndDate !== false,
    endAfterOccurrences: Math.max(1, Number(payload.endAfterOccurrences) || 1),
  };
}

function invokeReportHandler(handler, orgId, config, options = {}) {
  return runWithOrgId(
    orgId,
    () =>
      new Promise((resolve, reject) => {
        let responseBody;
        let settled = false;
        const finish = (body) => {
          responseBody = body;
          settled = true;
        };
        const res = {
          headersSent: false,
          statusCode: 200,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(body) {
            finish(body);
            return body;
          },
          send(body) {
            finish(body);
            return body;
          },
          setHeader() {},
        };
        const req = {
          headers: { "x-org-id": String(orgId) },
          query: {
            preview: "true",
            fields: config.fields.join(","),
            startDate:
              options.startDate || config.reportStartDate || config.startDate,
            endDate:
              options.endDate ||
              config.reportEndDate ||
              config.endDate ||
              moment().tz(TIMEZONE).format("YYYY-MM-DD"),
            department_id:
              options.departmentId ||
              (config.reportDepartments.length === 1
                ? config.reportDepartments[0]
                : undefined),
          },
          body: {},
        };
        Promise.resolve(handler(req, res, (error) => error && reject(error)))
          .then(() => {
            if (res.statusCode >= 400) {
              return reject(
                new Error(
                  responseBody?.message || "Report data could not be loaded",
                ),
              );
            }
            if (!settled) return resolve([]);
            const rows = Array.isArray(responseBody)
              ? responseBody
              : Array.isArray(responseBody?.rows)
                ? responseBody.rows
                : Array.isArray(responseBody?.data)
                  ? responseBody.data
                  : [];
            resolve(rows);
          })
          .catch(reject);
      }),
  );
}

async function getRowsForReportType(orgId, config, options = {}) {
  const departmentRows =
    config.reportDepartments.length > 1
      ? await Promise.all(
          config.reportDepartments.map((departmentId) =>
            invokeReportHandler(
              REPORT_HANDLERS[config.reportType],
              orgId,
              config,
              { ...options, departmentId },
            ),
          ),
        )
      : [
          await invokeReportHandler(
            REPORT_HANDLERS[config.reportType],
            orgId,
            config,
            options,
          ),
        ];
  let rows = [
    ...new Map(
      departmentRows.flat().map((row) => [JSON.stringify(row), row]),
    ).values(),
  ];
  if (config.projects.length && config.reportType.startsWith("tasks_")) {
    rows = rows.filter((row) => {
      const projectId = row.project_id ?? row.projectId;
      const projectName = row.project_name ?? row.projectName ?? row.project;
      return config.projects.some(
        (project) =>
          String(project) === String(projectId) ||
          String(project) === String(projectName),
      );
    });
  }
  return rows;
}

async function getReportRows(orgId, payload, options = {}) {
  const config = normalizeConfig(payload);
  if (config.reportType !== "custom_all") {
    return getRowsForReportType(orgId, config, options);
  }
  const rowsByReportType = await Promise.all(
    config.reportSources.map(async (source) => {
      const sourceRows = await getRowsForReportType(
        orgId,
        { ...config, reportType: source.reportType, fields: source.fields },
        options,
      );
      return sourceRows.map((row) => ({
        ...row,
        report_type: source.reportLabel,
      }));
    }),
  );
  return rowsByReportType.flat();
}

function parseProjectEmployeeIds(value) {
  let members = value;
  if (typeof members === "string") {
    try {
      members = JSON.parse(members);
    } catch {
      members = members.split(/[,;\s]+/).filter(Boolean);
    }
  }
  if (!Array.isArray(members)) members = members == null ? [] : [members];
  return members
    .map((member) => {
      if (member && typeof member === "object") {
        return (
          member.employee_id || member.employeeId || member.user_id || member.id
        );
      }
      return member;
    })
    .filter((employeeId) => employeeId != null && String(employeeId).trim())
    .map(String);
}

async function resolveRecipients(pool, orgId, config) {
  let recipients = config.recipients;
  if (
    config.recipientType === "all" ||
    config.recipientType === "departments"
  ) {
    const departmentIds =
      config.recipientType === "departments" ? config.departments : [];
    if (config.recipientType === "departments" && !departmentIds.length) {
      throw new Error("Select at least one department");
    }
    const [rows] = await pool.query(
      `SELECT DISTINCT e.email FROM employees e
       LEFT JOIN employee_professional ep ON ep.employee_id = e.employee_id
       WHERE e.email IS NOT NULL AND TRIM(e.email) <> ''
         AND COALESCE(e.status, 'Active') = 'Active'
         AND (? = 0 OR ep.department_id IN (?))`,
      [departmentIds.length ? 1 : 0, departmentIds],
    );
    recipients = rows.map((row) => row.email);
  } else if (config.recipientType === "projects") {
    if (!config.projects.length) throw new Error("Select at least one project");
    const [membershipRows] = await pool.query(
      "SELECT employee_list FROM sts_owners WHERE project_id IN (?) AND employee_list IS NOT NULL",
      [config.projects],
    );
    const employeeIds = [
      ...new Set(
        membershipRows.flatMap((row) =>
          parseProjectEmployeeIds(row.employee_list),
        ),
      ),
    ];
    if (!employeeIds.length)
      throw new Error("No employees are assigned to the selected projects");
    const [rows] = await pool.query(
      `SELECT DISTINCT email FROM employees
       WHERE employee_id IN (?) AND email IS NOT NULL AND TRIM(email) <> ''
         AND COALESCE(status, 'Active') = 'Active'`,
      [employeeIds],
    );
    recipients = rows.map((row) => row.email);
  } else if (config.recipientType === "groups") {
    if (!config.groupIds.length)
      throw new Error("Select at least one recipient group");
    const [rows] = await pool.query(
      "SELECT emails FROM email_report_groups WHERE id IN (?)",
      [config.groupIds],
    );
    recipients = rows.flatMap((row) => {
      if (Array.isArray(row.emails)) return row.emails;
      try {
        return JSON.parse(row.emails || "[]");
      } catch {
        return [];
      }
    });
  }
  const allAddresses = [...recipients, ...config.cc, ...config.bcc];
  if (
    !allAddresses.every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new Error("Enter valid email addresses for recipients, CC and BCC");
  }
  if (!recipients.length) throw new Error("Add at least one recipient");
  return {
    to: [...new Set(recipients)].join(","),
    cc: config.cc.join(","),
    bcc: config.bcc.join(","),
  };
}

async function buildAttachment(rows, fields) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Report");
  const headers = fields.map((field) => ({
    header: field,
    key: field,
    width: 22,
  }));
  worksheet.columns = headers;
  rows.forEach((row) => {
    const values = Object.fromEntries(
      fields.map((field) => {
        const value = row?.[field];
        const cellValue =
          value && typeof value === "object" && !(value instanceof Date)
            ? JSON.stringify(value)
            : (value ?? "");
        return [field, cellValue];
      }),
    );
    worksheet.addRow(values);
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function deliverReport(orgId, payload, options = {}) {
  const config = normalizeConfig(payload);
  const pool = await getPool(orgId);
  const addresses = await resolveRecipients(pool, orgId, config);
  const rows = await getReportRows(orgId, config, options);
  const attachmentFields =
    config.reportType === "custom_all"
      ? [...config.fields, "report_type"]
      : config.fields;
  if (config.attachmentFormat === "pdf" && attachmentFields.length > 13) {
    throw new Error("PDF reports are limited to 13 columns");
  }
  const attachment =
    config.attachmentFormat === "pdf"
      ? await renderPdfAttachment(orgId, config, rows, attachmentFields)
      : await buildAttachment(rows, attachmentFields);
  const extension = config.attachmentFormat === "pdf" ? "pdf" : "xlsx";
  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    ...addresses,
    subject: config.subject,
    text: config.body,
    attachments: [
      {
        filename: `${config.reportType}_report.${extension}`,
        content: attachment,
        contentType:
          config.attachmentFormat === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    ],
  });
  return { messageId: info.messageId, rowCount: rows.length };
}

async function createAttachment(orgId, payload) {
  const config = normalizeConfig(payload);
  const rows = await getReportRows(orgId, config);
  const attachmentFields =
    config.reportType === "custom_all"
      ? [...config.fields, "report_type"]
      : config.fields;
  return buildAttachment(rows, attachmentFields);
}

async function renderPdfAttachment(orgId, config, rows, pdfFields) {
  if (pdfFields.length > 13) {
    throw new Error("PDF reports are limited to 13 columns");
  }
  const pdfRows = rows.map((row) =>
    Object.fromEntries(pdfFields.map((field) => [field, row?.[field] ?? ""])),
  );
  const [organizations] = await db.query(
    "SELECT name, subdomain FROM organizations WHERE id = ? LIMIT 1",
    [orgId],
  );
  const organizationName =
    organizations[0]?.name || organizations[0]?.subdomain || "Organization";
  const fieldDisplayMap = {};
  if (config.reportType === "custom_all") {
    config.reportSources.forEach((source) => {
      const sourceMap = reportService.getFieldDisplayNames(source.reportType);
      source.fields.forEach((field) => {
        fieldDisplayMap[field] = sourceMap[field] || field.replace(/_/g, " ");
      });
    });
    fieldDisplayMap.report_type = "Report Type";
  } else {
    Object.assign(
      fieldDisplayMap,
      reportService.getFieldDisplayNames(config.reportType),
    );
  }
  const reportTitle =
    config.reportType === "custom_all"
      ? "Custom Report"
      : `${config.reportType.replace(/_/g, " ")} Report`;
  return reportRenders.renderPdfBuffer(
    `${organizationName} - ${reportTitle}`,
    pdfRows,
    { organization: organizationName, _field_display_map: fieldDisplayMap },
  );
}

async function createPdfAttachment(orgId, payload) {
  const config = normalizeConfig(payload);
  const rows = await getReportRows(orgId, config);
  const pdfFields =
    config.reportType === "custom_all"
      ? [...config.fields, "report_type"]
      : config.fields;
  return renderPdfAttachment(orgId, config, rows, pdfFields);
}

function isDue(config, now) {
  const start = moment
    .tz(config.startDate, "YYYY-MM-DD", TIMEZONE)
    .startOf("day");
  if (now.isBefore(start) || now.format("HH:mm") !== config.time) return false;
  const days = now.clone().startOf("day").diff(start, "days");
  if (config.frequency === "daily") return days % config.repeatEvery === 0;
  if (["weekly", "fortnightly"].includes(config.frequency)) {
    const weekdays = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    const weeks = now
      .clone()
      .startOf("week")
      .diff(start.clone().startOf("week"), "weeks");
    const selectedDays = Array.isArray(config.repeatOn)
      ? config.repeatOn
      : [config.repeatOn || "Monday"];
    return (
      selectedDays.includes(weekdays[now.day()]) &&
      weeks >= 0 &&
      weeks % config.repeatEvery === 0
    );
  }
  const months = now.diff(start, "months");
  const scheduledDay = Math.min(
    config.dayOfMonth || start.date(),
    now.daysInMonth(),
  );
  return (
    months >= 0 &&
    months % config.repeatEvery === 0 &&
    now.date() === scheduledDay
  );
}

function getScheduleRange(config, now) {
  const period = config.reportPeriod || config.frequency;
  let start;
  let end;
  if (period === "daily") {
    start = now.clone().subtract(1, "day").startOf("day");
    end = start.clone().endOf("day");
  } else if (period === "weekly" || period === "fortnightly") {
    end = now.clone().subtract(1, "day").endOf("day");
    start = end
      .clone()
      .subtract(period === "weekly" ? 6 : 13, "days")
      .startOf("day");
  } else if (period === "monthly") {
    start = now.clone().subtract(1, "month").startOf("month");
    end = now.clone().subtract(1, "month").endOf("month");
  } else if (period === "quarterly") {
    start = now.clone().subtract(3, "months").startOf("month");
    end = now.clone().subtract(1, "month").endOf("month");
  } else if (period === "six_months") {
    start = now.clone().subtract(6, "months").startOf("month");
    end = now.clone().subtract(1, "month").endOf("month");
  } else {
    start = now.clone().subtract(1, "year").startOf("year");
    end = now.clone().subtract(1, "year").endOf("year");
  }
  return {
    startDate: start.format("YYYY-MM-DD"),
    endDate: end.format("YYYY-MM-DD"),
  };
}

async function runDueSchedules() {
  const [organizations] = await db.query("SELECT id FROM organizations");
  const now = moment().tz(TIMEZONE);
  for (const organization of organizations) {
    try {
      const pool = await getPool(organization.id);
      const [schedules] = await pool.query(
        "SELECT id, config_json, occurrences_sent, last_run_key FROM email_report_schedules WHERE is_enabled = 1",
      );
      for (const schedule of schedules) {
        const config =
          typeof schedule.config_json === "string"
            ? JSON.parse(schedule.config_json)
            : schedule.config_json;
        const runKey = now.format("YYYYMMDDHHmm");
        if (schedule.last_run_key === runKey || !isDue(config, now)) continue;
        if (
          !config.noEndDate &&
          schedule.occurrences_sent >= config.endAfterOccurrences
        ) {
          await pool.query(
            "UPDATE email_report_schedules SET is_enabled = 0 WHERE id = ?",
            [schedule.id],
          );
          continue;
        }
        const [claim] = await pool.query(
          "UPDATE email_report_schedules SET last_run_key = ? WHERE id = ? AND (last_run_key IS NULL OR last_run_key <> ?)",
          [runKey, schedule.id, runKey],
        );
        if (!claim.affectedRows) continue;
        try {
          await deliverReport(
            organization.id,
            config,
            getScheduleRange(config, now),
          );
          const nextOccurrences = schedule.occurrences_sent + 1;
          await pool.query(
            "UPDATE email_report_schedules SET occurrences_sent = ?, is_enabled = ? WHERE id = ?",
            [
              nextOccurrences,
              !config.noEndDate && nextOccurrences >= config.endAfterOccurrences
                ? 0
                : 1,
              schedule.id,
            ],
          );
        } catch (error) {
          console.error(
            `[emailReports] schedule ${schedule.id} failed`,
            error.message,
          );
        }
      }
    } catch (error) {
      console.error(
        `[emailReports] org ${organization.id} scheduler failed`,
        error.message,
      );
    }
  }
}

async function listSchedules(orgId) {
  const pool = await getPool(orgId);
  const [rows] = await pool.query(
    "SELECT id, config_json, is_enabled, occurrences_sent, created_at, updated_at FROM email_report_schedules ORDER BY updated_at DESC",
  );
  return rows.map((row) => ({
    id: row.id,
    ...((typeof row.config_json === "string"
      ? JSON.parse(row.config_json)
      : row.config_json) || {}),
    enabled: Boolean(row.is_enabled),
    occurrencesSent: row.occurrences_sent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

async function saveSchedule(orgId, payload, userId) {
  const pool = await getPool(orgId);
  const config = normalizeConfig(payload);
  if (
    ["weekly", "fortnightly"].includes(config.frequency) &&
    !config.repeatOn.length
  ) {
    throw new Error("Select at least one day for weekly delivery");
  }
  if (config.recipientType === "specific" && !config.recipients.length) {
    throw new Error("Add at least one recipient email address");
  }
  if (config.recipientType === "projects" && !config.projects.length) {
    throw new Error("Select at least one project");
  }
  if (config.recipientType === "groups" && !config.groupIds.length) {
    throw new Error("Select at least one recipient group");
  }
  if (config.recipientType === "departments" && !config.departments.length) {
    throw new Error("Select at least one recipient department");
  }
  if (
    ![...config.recipients, ...config.cc, ...config.bcc].every((email) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    )
  ) {
    throw new Error("Enter valid email addresses for recipients, CC and BCC");
  }
  const enabled = payload.enabled === false ? 0 : 1;
  if (payload.id) {
    await pool.query(
      "UPDATE email_report_schedules SET config_json = ?, is_enabled = ?, occurrences_sent = 0, last_run_key = NULL WHERE id = ?",
      [JSON.stringify(config), enabled, payload.id],
    );
    return Number(payload.id);
  }
  const [result] = await pool.query(
    "INSERT INTO email_report_schedules (config_json, is_enabled, created_by) VALUES (?, ?, ?)",
    [JSON.stringify(config), enabled, userId || null],
  );
  return result.insertId;
}

async function getOptions(orgId) {
  const pool = await getPool(orgId);
  const [[projects], [groupRows]] = await Promise.all([
    pool.query(
      "SELECT id AS value, project_name AS label FROM add_project WHERE org_id = ? ORDER BY project_name",
      [orgId],
    ),
    pool.query(
      "SELECT id, name, emails FROM email_report_groups ORDER BY name",
    ),
  ]);
  const groups = groupRows.map((group) => ({
    ...group,
    emails: Array.isArray(group.emails)
      ? group.emails
      : JSON.parse(group.emails || "[]"),
  }));
  return { projects, groups };
}

async function createGroup(orgId, payload = {}) {
  const name = String(payload.name || "").trim();
  const emails = Array.isArray(payload.emails)
    ? [
        ...new Set(
          payload.emails.map((email) => String(email).trim()).filter(Boolean),
        ),
      ]
    : [];
  if (!name) throw new Error("Group name is required");
  if (name.length > 120)
    throw new Error("Group name cannot exceed 120 characters");
  if (
    !emails.length ||
    !emails.every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new Error("Add at least one valid email address");
  }
  const pool = await getPool(orgId);
  const [result] = await pool.query(
    "INSERT INTO email_report_groups (name, emails) VALUES (?, ?)",
    [name, JSON.stringify(emails)],
  );
  return { id: result.insertId, name, emails };
}

async function deleteGroup(orgId, groupId) {
  const pool = await getPool(orgId);
  const [schedules] = await pool.query(
    "SELECT id, config_json, is_enabled FROM email_report_schedules",
  );
  for (const schedule of schedules) {
    const config =
      typeof schedule.config_json === "string"
        ? JSON.parse(schedule.config_json)
        : schedule.config_json;
    if (config?.recipientType !== "groups" || !Array.isArray(config.groupIds)) {
      continue;
    }
    const groupIds = config.groupIds.filter(
      (id) => String(id) !== String(groupId),
    );
    if (groupIds.length === config.groupIds.length) continue;
    config.groupIds = groupIds;
    await pool.query(
      "UPDATE email_report_schedules SET config_json = ?, is_enabled = ? WHERE id = ?",
      [
        JSON.stringify(config),
        groupIds.length ? schedule.is_enabled : 0,
        schedule.id,
      ],
    );
  }
  await pool.query("DELETE FROM email_report_groups WHERE id = ?", [groupId]);
}

async function updateGroup(orgId, groupId, payload = {}) {
  const name = String(payload.name || "").trim();
  const emails = Array.isArray(payload.emails)
    ? [
        ...new Set(
          payload.emails.map((email) => String(email).trim()).filter(Boolean),
        ),
      ]
    : [];
  if (!name) throw new Error("Group name is required");
  if (name.length > 120)
    throw new Error("Group name cannot exceed 120 characters");
  if (
    !emails.length ||
    !emails.every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new Error("Add at least one valid email address");
  }
  const pool = await getPool(orgId);
  const [result] = await pool.query(
    "UPDATE email_report_groups SET name = ?, emails = ? WHERE id = ?",
    [name, JSON.stringify(emails), groupId],
  );
  if (!result.affectedRows) throw new Error("Recipient group not found");
  return { id: Number(groupId), name, emails };
}

module.exports = {
  getOptions,
  createGroup,
  updateGroup,
  deleteGroup,
  getReportRows,
  listSchedules,
  saveSchedule,
  deliverReport,
  createAttachment,
  createPdfAttachment,
  runDueSchedules,
};
