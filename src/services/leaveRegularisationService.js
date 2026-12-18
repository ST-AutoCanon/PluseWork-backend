let tenantPoolManager = null;
try {
  tenantPoolManager = require("../db/tenantPoolManager");
} catch (e) {
  tenantPoolManager = null;
}

const LEAVE_REGULARISATION_QUERIES = require("../constants/leaveRegularisationQueries");
const attendanceService = require("./attendanceService");
const orgWorkHoursService = require("./orgWorkHours.service");
const regularisationSchemaPromises = new WeakMap();

function isValidDateString(dateStr) {
  return typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKey(dateKey) {
  if (!isValidDateString(dateKey)) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function addDays(dateKey, days) {
  const d = parseDateKey(dateKey);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

function getDateRange(fromDate, toDate) {
  const start = parseDateKey(fromDate);
  const end = parseDateKey(toDate);
  if (!start || !end) return [];

  const dates = [];
  let cur = fromDate;

  while (cur && cur <= toDate) {
    dates.push(cur);
    if (cur === toDate) break;
    cur = addDays(cur, 1);
  }

  return dates;
}

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isSunday(dateKey) {
  const d = parseDateKey(dateKey);
  if (!d) return false;
  return d.getDay() === 0;
}

function extractDateKey(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (trimmed.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
  }

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return toDateKey(d);
}

function buildAttendanceMap(rows) {
  const map = new Map();

  for (const row of rows || []) {
    const key =
      extractDateKey(row.attendance_date) ||
      extractDateKey(row.punchin_time) ||
      extractDateKey(row.punchout_time);

    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }

  for (const [key, arr] of map.entries()) {
    arr.sort((a, b) => {
      const at = new Date(a.punchin_time || a.punchout_time || 0).getTime();
      const bt = new Date(b.punchin_time || b.punchout_time || 0).getTime();
      return at - bt;
    });
    map.set(key, arr);
  }

  return map;
}

function buildLeaveSet(rows) {
  const set = new Set();

  for (const row of rows || []) {
    const start = extractDateKey(row.start_date);
    const end = extractDateKey(row.end_date);
    if (!start || !end) continue;

    let cur = start;
    while (cur && cur <= end) {
      set.add(cur);
      if (cur === end) break;
      cur = addDays(cur, 1);
    }
  }

  return set;
}

function buildHolidaySet(rows) {
  const set = new Set();
  for (const row of rows || []) {
    const key = extractDateKey(row.date);
    if (key) set.add(key);
  }
  return set;
}

function hasPunchIn(rows) {
  return rows.some((r) => !!r.punchin_time);
}

function isAutomaticPunchOut(row) {
  const punchMode = normalizeText(row.punchmode);
  const punchOutDevice = normalizeText(row.punchout_device);
  const punchOutLocation = normalizeText(row.punchout_location);

  return (
    punchMode === "automatic" ||
    punchOutDevice === "automatic" ||
    punchOutLocation === "automatic"
  );
}

function hasPunchOut(rows) {
  return rows.some((r) => !!r.punchout_time && !isAutomaticPunchOut(r));
}

function hasMissedPunchOut(rows) {
  return rows.some((r) => {
    const hasPunchInRecord = normalizeText(r.punch_status) === "punch in";
    const hasAutomaticPunchOut = !!r.punchout_time && isAutomaticPunchOut(r);

    return (
      hasPunchInRecord ||
      hasAutomaticPunchOut ||
      (!!r.punchin_time && !r.punchout_time)
    );
  });
}

function hasAutomaticMode(rows) {
  return rows.some((r) => normalizeText(r.punchmode) === "automatic");
}

function looksLate(rows) {
  return rows.some((r) => {
    // Check explicit late_login column first
    if (r.late_login && Number(r.late_login) === 1) {
      return true;
    }
    // Fallback to punch_status text matching
    const status = normalizeText(r.punch_status);
    return status.includes("late") || status.includes("late login");
  });
}

function validateReason(reason) {
  return [
    "missed_punch_out",
    "late_login",
    "missed_apply_leave",
    "deficit_in_punch_hours",
  ].includes(reason);
}

function validateRange(fromDate, toDate) {
  if (!isValidDateString(fromDate) || !isValidDateString(toDate)) {
    return {
      valid: false,
      message: "Invalid date format. Use YYYY-MM-DD.",
    };
  }

  if (fromDate > toDate) {
    return {
      valid: false,
      message: "'fromDate' must be on or before 'toDate'.",
    };
  }

  const days = getDateRange(fromDate, toDate);
  if (days.length > 31) {
    return {
      valid: false,
      message: "Date range must not exceed 31 days.",
    };
  }

  return { valid: true };
}

function getTenantPool(orgId) {
  if (
    !tenantPoolManager ||
    typeof tenantPoolManager.getTenantPool !== "function"
  ) {
    throw new Error("tenantPoolManager is not available.");
  }

  const sanitizeDbName = tenantPoolManager.sanitizeDbName || ((n) => n);
  const dbName = sanitizeDbName(`tenant_${orgId}`);
  return tenantPoolManager.getTenantPool(dbName);
}

async function queryTenant(orgId, sql, params = []) {
  const pool = await getTenantPool(orgId);
  if (!pool || typeof pool.execute !== "function") {
    throw new Error("Tenant pool is not available.");
  }
  return pool.execute(sql, params);
}

async function ensureDeficitRegularisationType(orgId) {
  const pool = await getTenantPool(orgId);
  if (regularisationSchemaPromises.has(pool)) {
    return regularisationSchemaPromises.get(pool);
  }

  const migration = (async () => {
    const [rows] = await pool.execute(
      `
        SELECT COLUMN_TYPE
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'leave_regularisation_requests'
          AND COLUMN_NAME = 'regularisation_type'
        LIMIT 1
      `,
    );
    const columnType = rows?.[0]?.COLUMN_TYPE;

    if (!columnType) {
      throw new Error(
        "leave_regularisation_requests.regularisation_type column was not found.",
      );
    }

    if (!/^enum\(/i.test(columnType)) return;

    const allowedTypes = Array.from(
      columnType.matchAll(/'((?:''|[^'])*)'/g),
      (match) => match[1].replace(/''/g, "'"),
    );
    if (!allowedTypes.length) {
      throw new Error(
        "Could not read allowed regularisation types from the tenant schema.",
      );
    }

    if (allowedTypes.includes("deficit_in_punch_hours")) return;

    allowedTypes.push("deficit_in_punch_hours");
    const enumValues = allowedTypes
      .map((value) => `'${value.replace(/'/g, "''")}'`)
      .join(",");

    await pool.query(`
      ALTER TABLE leave_regularisation_requests
      MODIFY COLUMN regularisation_type
        ENUM(${enumValues}) COLLATE utf8mb4_general_ci NOT NULL
    `);
  })();

  regularisationSchemaPromises.set(pool, migration);
  migration.catch(() => regularisationSchemaPromises.delete(pool));
  return migration;
}

async function hasColumn(orgId, tableName, columnName) {
  if (!orgId || !tableName || !columnName) return false;

  try {
    const [rows] = await queryTenant(
      orgId,
      `
        SELECT 1 AS exists_flag
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
          AND COLUMN_NAME = ?
        LIMIT 1
      `,
      [tableName, columnName],
    );

    return Array.isArray(rows) && rows.length > 0;
  } catch (err) {
    console.warn(
      "[hasColumn] check failed:",
      err?.sqlMessage || err?.message || err,
    );
    return false;
  }
}

function capitalizeStatus(status) {
  const s = String(status || "")
    .trim()
    .toLowerCase();
  if (!s) return "";
  if (s === "pending") return "Pending";
  if (s === "approved") return "Approved";
  if (s === "rejected") return "Rejected";
  return "";
}

function normalizeRole(role) {
  return String(role || "")
    .toLowerCase()
    .replace(/[_\s]+/g, " ")
    .trim();
}

async function findExistingRequestForDate({
  employeeId,
  orgId,
  regularisationType,
  dateKey,
  excludeRequestId = null,
}) {
  const [rows] = await queryTenant(
    orgId,
    LEAVE_REGULARISATION_QUERIES.GET_EXISTING_REQUEST_BY_DATE_AND_TYPE,
    [
      employeeId,
      orgId,
      regularisationType,
      dateKey,
      dateKey,
      excludeRequestId,
      excludeRequestId,
    ],
  );
  return rows?.[0] || null;
}

async function getEmployeeJoiningDate(employeeId, orgId) {
  const [rows] = await queryTenant(
    orgId,
    LEAVE_REGULARISATION_QUERIES.GET_EMPLOYEE_JOINING_DATE,
    [employeeId, orgId],
  );
  return extractDateKey(rows?.[0]?.joining_date);
}

async function getEligibleDates({
  employeeId,
  orgId,
  regularisationType,
  fromDate,
  toDate,
}) {
  const reason = String(regularisationType || "").trim();

  if (!employeeId || !orgId) {
    return {
      success: false,
      status: 400,
      message: "Employee ID and Org ID are required.",
    };
  }

  if (!validateReason(reason)) {
    return {
      success: false,
      status: 400,
      message: "Invalid regularisation type.",
    };
  }

  const rangeCheck = validateRange(fromDate, toDate);
  if (!rangeCheck.valid) {
    return {
      success: false,
      status: 400,
      message: rangeCheck.message,
    };
  }

  let joiningDate = null;
  if (reason === "missed_apply_leave") {
    try {
      joiningDate = await getEmployeeJoiningDate(employeeId, orgId);
    } catch (err) {
      console.error("[getEligibleDates] joining date query failed:", err);
      return {
        success: false,
        status: 500,
        message: "Failed to validate employee date of joining.",
      };
    }
  }

  let attendanceRows = [];
  let leaveRows = [];
  let holidayRows = [];

  try {
    [attendanceRows] = await queryTenant(
      orgId,
      LEAVE_REGULARISATION_QUERIES.GET_ATTENDANCE_RECORDS_BY_RANGE,
      [employeeId, orgId, fromDate, toDate],
    );
  } catch (err) {
    console.warn("[getEligibleDates] attendance query failed:", err?.message);
    attendanceRows = [];
  }

  try {
    [leaveRows] = await queryTenant(
      orgId,
      LEAVE_REGULARISATION_QUERIES.GET_APPROVED_LEAVES_BY_RANGE,
      [employeeId, orgId, toDate, fromDate],
    );
  } catch (err) {
    console.warn("[getEligibleDates] leave query failed:", err?.message);
    leaveRows = [];
  }

  try {
    [holidayRows] = await queryTenant(
      orgId,
      LEAVE_REGULARISATION_QUERIES.GET_HOLIDAYS_BY_RANGE,
      [fromDate, toDate],
    );
  } catch (err) {
    console.warn("[getEligibleDates] holiday query failed:", err?.message);
    holidayRows = [];
  }

  const attendanceMap = buildAttendanceMap(attendanceRows);
  const leaveSet = buildLeaveSet(leaveRows);
  const holidaySet = buildHolidaySet(holidayRows);

  let config = null;
  try {
    config = await attendanceService.getLoginHoursConfig(orgId);
  } catch (e) {
    config = null;
  }

  const bufferMinutes = config?.buffer_minutes ?? config?.bufferMinutes ?? 10;
  const punchInStart = config?.punch_in_start ?? config?.punchInStart ?? null;
  let requiredDailyMinutes =
    config?.required_daily_minutes ?? config?.requiredDailyMinutes ?? 480;
  if (reason === "deficit_in_punch_hours") {
    const workHoursConfig = await orgWorkHoursService.getWorkHours(orgId);
    const configuredWorkHours = Number(workHoursConfig?.work_hours ?? 8);
    const workHours =
      Number.isFinite(configuredWorkHours) &&
      configuredWorkHours >= 1 &&
      configuredWorkHours <= 24
        ? configuredWorkHours
        : 8;
    requiredDailyMinutes = workHours * 60;
  }
  const allowedLateStreaks =
    config?.allowed_late_streaks ?? config?.allowedLateStreaks ?? 2;
  const streakPeriod =
    config?.streak_period ?? config?.streakPeriod ?? "monthly";

  const allDates = getDateRange(fromDate, toDate);
  const lateDates = [];

  for (const dateKey of allDates) {
    const rows = attendanceMap.get(dateKey) || [];
    const earliest = rows
      .filter((r) => r.punchin_time)
      .map((r) => r.punchin_time)
      .sort()[0];

    if (earliest && punchInStart) {
      try {
        const earliestTime = new Date(earliest);
        const cmp = new Date(`${dateKey}T${punchInStart}`);
        cmp.setMinutes(cmp.getMinutes() + Number(bufferMinutes || 0));
        if (earliestTime > cmp) {
          lateDates.push(dateKey);
        }
      } catch (e) {}
    }
  }

  const eligibleDates = getDateRange(fromDate, toDate).filter((dateKey) =>
    (!joiningDate || dateKey >= joiningDate) &&
      evaluateDateForReason(
        dateKey,
        reason,
        attendanceMap,
        leaveSet,
        holidaySet,
        {
          punchInStart,
          bufferMinutes,
          requiredDailyMinutes,
          allowedLateStreaks,
          streakPeriod,
          lateDates,
        },
      ),
  );

  // FIXED DEBUG LOG (inside function)
  console.log(
    `[getEligibleDates] For ${reason} on ${fromDate} to ${toDate}: ${eligibleDates.length} dates →`,
    eligibleDates,
  );

  return {
    success: true,
    status: 200,
    message: "Eligible dates fetched successfully.",
    data: {
      regularisationType: reason,
      fromDate,
      toDate,
      eligibleDates,
      totalEligible: eligibleDates.length,
      ...(reason === "deficit_in_punch_hours" ? { requiredDailyMinutes } : {}),
    },
  };
}
function evaluateDateForReason(
  dateKey,
  reason,
  attendanceMap,
  leaveSet,
  holidaySet,
  config = {},
) {
  if (!dateKey) return false;
  if (holidaySet.has(dateKey)) return false;
  if (isSunday(dateKey)) return false;
  if (leaveSet.has(dateKey)) return false;

  const rows = attendanceMap.get(dateKey) || [];
  const hasRows = rows.length > 0;
  const punchIn = hasPunchIn(rows);
  const punchOut = hasPunchOut(rows);

  if (reason === "missed_punch_out") {
    return hasMissedPunchOut(rows);
  }

  if (reason === "late_login") {
    // 1. Explicit late_login flag (best)
    if (rows.some((r) => Number(r.late_login) === 1)) return true;

    // 2. Time-based comparison
    const { punchInStart, bufferMinutes = 10 } = config;
    if (punchInStart && punchIn) {
      const earliest = rows
        .filter((r) => r.punchin_time)
        .map((r) => new Date(r.punchin_time))
        .sort((a, b) => a - b)[0];

      if (earliest) {
        const threshold = new Date(`${dateKey}T${punchInStart}`);
        threshold.setMinutes(threshold.getMinutes() + Number(bufferMinutes));
        if (earliest > threshold) return true;
      }
    }

    // 3. Fallback text match
    return rows.some((r) => {
      const status = String(r.punch_status || "").toLowerCase();
      return status.includes("late");
    });
  }

  if (reason === "missed_apply_leave") {
    return !hasRows || (!punchIn && !punchOut);
  }

  if (reason === "deficit_in_punch_hours") {
    const required = Number(config?.requiredDailyMinutes ?? 480);
    let worked = 0;
    for (const r of rows) {
      if (r.punchin_time && r.punchout_time) {
        const inT = new Date(r.punchin_time);
        const outT = new Date(r.punchout_time);
        if (outT > inT) worked += Math.round((outT - inT) / 60000);
      }
    }
    return worked > 0 && worked < required;
  }

  return false;
}

async function submitRegularisation({
  employeeId,
  orgId,
  regularisationType,
  selectedDates,
  comment,
}) {
  const reason = String(regularisationType || "").trim();
  const dates = Array.isArray(selectedDates) ? selectedDates : [];
  const cleanDates = [...new Set(dates.map((d) => String(d).trim()))].filter(
    isValidDateString,
  );

  if (!employeeId || !orgId) {
    return {
      success: false,
      status: 400,
      message: "Employee ID and Org ID are required.",
    };
  }

  if (!validateReason(reason)) {
    return {
      success: false,
      status: 400,
      message: "Invalid regularisation type.",
    };
  }

  if (reason === "deficit_in_punch_hours") {
    try {
      await ensureDeficitRegularisationType(orgId);
    } catch (err) {
      console.error(
        "[submitRegularisation] failed to update regularisation type schema:",
        err,
      );
      return {
        success: false,
        status: 500,
        message: "Failed to prepare the regularisation request schema.",
      };
    }
  }

  if (cleanDates.length === 0) {
    return {
      success: false,
      status: 400,
      message: "Please select at least one valid date.",
    };
  }

  if (!comment || !String(comment).trim()) {
    return {
      success: false,
      status: 400,
      message: "Comment is required.",
    };
  }

  for (const dateKey of cleanDates) {
    const eligible = await getEligibleDates({
      employeeId,
      orgId,
      regularisationType: reason,
      fromDate: dateKey,
      toDate: dateKey,
    });

    if (!eligible.success) return eligible;

    const allowed = new Set(eligible.data.eligibleDates || []);
    if (!allowed.has(dateKey)) {
      return {
        success: false,
        status: 400,
        message: `Selected date ${dateKey} is not eligible for ${reason}.`,
      };
    }
  }

  for (const dateKey of cleanDates) {
    const existing = await findExistingRequestForDate({
      employeeId,
      orgId,
      regularisationType: reason,
      dateKey,
    });
    if (existing) {
      return {
        success: false,
        status: 409,
        message: `A ${reason} request already exists for ${dateKey}.`,
      };
    }
  }

  const sortedDates = [...cleanDates].sort();
  const primaryDate = sortedDates[0];

  try {
    const [insertResult] = await queryTenant(
      orgId,
      LEAVE_REGULARISATION_QUERIES.INSERT_REGULARISATION_REQUEST,
      [
        orgId,
        employeeId,
        reason,
        JSON.stringify(sortedDates),
        primaryDate,
        String(comment).trim(),
      ],
    );

    return {
      success: true,
      status: 200,
      message: "Regularisation request submitted successfully.",
      data: {
        requestId: insertResult.insertId,
        regularisationType: reason,
        primaryDate,
        selectedDates: sortedDates,
        status: "Pending",
      },
    };
  } catch (err) {
    console.error("[submitRegularisation] insert error:", err);
    return {
      success: false,
      status: 500,
      message:
        err?.sqlMessage ||
        err?.message ||
        "Failed to save regularisation request.",
    };
  }
}

async function getRegularisationRequests({
  employeeId,
  orgId,
  role = "",
  scope = "self",
  status = "",
  fromDate = "",
  toDate = "",
  search = "",
}) {
  if (!orgId) {
    return {
      success: false,
      status: 400,
      message: "Org ID is required.",
    };
  }

  const normalizedScope = String(scope || "self")
    .trim()
    .toLowerCase();
  const normalizedRole = normalizeRole(role);

  const applyFilters = (sql, baseParams = []) => {
    const filters = [];
    const filterParams = [];

    if (status) {
      const normalizedStatus = capitalizeStatus(status);
      if (normalizedStatus) {
        filters.push("l.status = ?");
        filterParams.push(normalizedStatus);
      }
    }

    if (isValidDateString(fromDate)) {
      filters.push("DATE(COALESCE(l.primary_date, l.created_at)) >= ?");
      filterParams.push(fromDate);
    }

    if (isValidDateString(toDate)) {
      filters.push("DATE(COALESCE(l.primary_date, l.created_at)) <= ?");
      filterParams.push(toDate);
    }

    if (String(search || "").trim()) {
      const like = `%${String(search).trim().toLowerCase()}%`;
      filters.push(
        `(LOWER(COALESCE(e.first_name, '')) LIKE ?
          OR LOWER(COALESCE(e.last_name, '')) LIKE ?
          OR LOWER(CONCAT(COALESCE(e.first_name, ''), ' ', COALESCE(e.last_name, ''))) LIKE ?
          OR LOWER(l.employee_id) LIKE ?
          OR LOWER(l.regularisation_type) LIKE ?
          OR LOWER(COALESCE(l.comment, '')) LIKE ?
          OR LOWER(COALESCE(l.approver_comments, '')) LIKE ?)`,
      );
      filterParams.push(like, like, like, like, like, like, like);
    }

    if (filters.length > 0) {
      const baseQuery = sql.trim().replace(/ORDER BY[\s\S]*$/i, "");
      sql = `
        ${baseQuery}
        ${baseQuery.toLowerCase().includes("where") ? "AND" : "WHERE"}
        ${filters.join(" AND ")}
        ORDER BY l.created_at DESC
      `;
    }

    return { sql, params: baseParams.concat(filterParams) };
  };

  if (
    normalizedScope === "all" ||
    normalizedRole === "admin" ||
    normalizedRole === "ceo"
  ) {
    let sql = LEAVE_REGULARISATION_QUERIES.GET_ALL_REGULARISATION_REQUESTS;
    const final = applyFilters(sql, [orgId]);
    const [rows] = await queryTenant(orgId, final.sql, final.params);

    return {
      success: true,
      status: 200,
      message: "Regularisation requests fetched successfully.",
      data: rows || [],
    };
  }

  if (normalizedScope === "team") {
    let sql = "";
    let params = [];

    if (normalizedRole === "manager") {
      sql =
        LEAVE_REGULARISATION_QUERIES.GET_TEAM_REGULARISATION_REQUESTS_BY_DEPARTMENT;
      params = [employeeId, orgId, employeeId];
    } else if (normalizedRole === "supervisor") {
      sql =
        LEAVE_REGULARISATION_QUERIES.GET_TEAM_REGULARISATION_REQUESTS_BY_SUPERVISOR;
      params = [orgId, employeeId, employeeId];
    } else {
      sql =
        LEAVE_REGULARISATION_QUERIES.GET_TEAM_REGULARISATION_REQUESTS_BY_DEPARTMENT;
      params = [employeeId, orgId, employeeId];
    }

    const final = applyFilters(sql, params);
    const [rows] = await queryTenant(orgId, final.sql, final.params);

    return {
      success: true,
      status: 200,
      message: "Regularisation requests fetched successfully.",
      data: rows || [],
    };
  }

  let sql = LEAVE_REGULARISATION_QUERIES.GET_MY_REGULARISATION_REQUESTS;
  const final = applyFilters(sql, [employeeId, orgId]);
  const [rows] = await queryTenant(orgId, final.sql, final.params);

  return {
    success: true,
    status: 200,
    message: "Regularisation requests fetched successfully.",
    data: rows || [],
  };
}

async function getMyRegularisationRequests({ employeeId, orgId }) {
  return getRegularisationRequests({
    employeeId,
    orgId,
    scope: "self",
  });
}

async function updateRegularisationRequest({
  orgId,
  employeeId,
  role,
  id,
  status,
  approverComments = "",
  approverName = "",
  approverId = "",
  regularisationType = "",
  selectedDates = [],
  comment = "",
  primaryDate = "",
}) {
  if (!orgId || !employeeId || !id) {
    return {
      success: false,
      status: 400,
      message: "Missing org_id, employee_id or request id.",
    };
  }

  const normalizedRole = normalizeRole(role);

  const approverRoles = [
    "admin",
    "ceo",
    "hr",
    "manager",
    "supervisor",
    "super admin",
    "superadmin",
    "super_admin",
  ];

  const isApprover = approverRoles.includes(normalizedRole);

  const [rows] = await queryTenant(
    orgId,
    `
      SELECT id, employee_id, status
      FROM leave_regularisation_requests
      WHERE id = ? AND org_id = ?
      LIMIT 1
    `,
    [id, orgId],
  );

  const existing = rows?.[0];
  if (!existing) {
    return {
      success: false,
      status: 404,
      message: "Regularisation request not found.",
    };
  }

  const isOwner =
    String(existing.employee_id).trim() === String(employeeId).trim();

  const hasEditPayload =
    (Array.isArray(selectedDates) && selectedDates.length > 0) ||
    String(regularisationType || "").trim() !== "" ||
    String(comment || "").trim() !== "" ||
    String(primaryDate || "").trim() !== "";

  const hasApproverPayload =
    String(status || "").trim() !== "" ||
    String(approverComments || "").trim() !== "" ||
    String(approverName || "").trim() !== "";

  if (isOwner && hasEditPayload) {
    if (
      String(existing.status || "")
        .trim()
        .toLowerCase() !== "pending"
    ) {
      return {
        success: false,
        status: 403,
        message: "Only pending regularisation requests can be edited.",
      };
    }

    const cleanDates = Array.isArray(selectedDates)
      ? [...new Set(selectedDates.map((d) => String(d).trim()))].filter(
          isValidDateString,
        )
      : [];

    if (cleanDates.length === 0) {
      return {
        success: false,
        status: 400,
        message: "Please select at least one valid date.",
      };
    }

    const reason = String(regularisationType || "").trim();
    if (!validateReason(reason)) {
      return {
        success: false,
        status: 400,
        message: "Invalid regularisation type.",
      };
    }

    if (reason === "missed_apply_leave") {
      let joiningDate;
      try {
        joiningDate = await getEmployeeJoiningDate(employeeId, orgId);
      } catch (err) {
        console.error(
          "[updateRegularisationRequest] joining date query failed:",
          err,
        );
        return {
          success: false,
          status: 500,
          message: "Failed to validate employee date of joining.",
        };
      }

      if (joiningDate && cleanDates.some((dateKey) => dateKey < joiningDate)) {
        return {
          success: false,
          status: 400,
          message:
            "Selected dates cannot be before the employee's date of joining.",
        };
      }
    }

    for (const dateKey of cleanDates) {
      const duplicate = await findExistingRequestForDate({
        employeeId,
        orgId,
        regularisationType: reason,
        dateKey,
        excludeRequestId: id,
      });
      if (duplicate) {
        return {
          success: false,
          status: 409,
          message: `A ${reason} request already exists for ${dateKey}.`,
        };
      }
    }

    const tableName = "leave_regularisation_requests";
    const canUseSelectedDatesJson = await hasColumn(
      orgId,
      tableName,
      "selected_dates_json",
    );
    const canUseRegularisationType = await hasColumn(
      orgId,
      tableName,
      "regularisation_type",
    );
    const canUseComment = await hasColumn(orgId, tableName, "comment");
    const canUseComments = await hasColumn(orgId, tableName, "comments");

    const setParts = [];
    const params = [];

    if (canUseRegularisationType) {
      setParts.push("regularisation_type = ?");
      params.push(reason);
    }

    setParts.push("selected_dates = ?");
    params.push(JSON.stringify(cleanDates));

    if (canUseSelectedDatesJson) {
      setParts.push("selected_dates_json = ?");
      params.push(JSON.stringify(cleanDates));
    }

    setParts.push("primary_date = ?");
    params.push(primaryDate || cleanDates[0] || null);

    if (canUseComment) {
      setParts.push("comment = ?");
      params.push(String(comment || "").trim());
    } else if (canUseComments) {
      setParts.push("comments = ?");
      params.push(String(comment || "").trim());
    }

    setParts.push("updated_at = NOW()");

    const sql = `
      UPDATE leave_regularisation_requests
      SET ${setParts.join(", ")}
      WHERE id = ? AND org_id = ? AND employee_id = ?
    `;

    params.push(id, orgId, employeeId);

    const [result] = await queryTenant(orgId, sql, params);

    if (!result || result.affectedRows === 0) {
      return {
        success: false,
        status: 404,
        message: "Regularisation request not found.",
      };
    }

    return {
      success: true,
      status: 200,
      message: "Regularisation request updated successfully.",
      data: {
        id,
        regularisationType: reason,
        selectedDates: cleanDates,
        primaryDate: primaryDate || cleanDates[0] || null,
        comment: String(comment || "").trim(),
      },
    };
  }

  if (hasApproverPayload && !isApprover) {
    return {
      success: false,
      status: 403,
      message: "You are not allowed to update regularisation requests.",
    };
  }

  if (!isApprover) {
    return {
      success: false,
      status: 403,
      message: "You are not allowed to update regularisation requests.",
    };
  }

  const normalizedStatus = capitalizeStatus(status);
  if (!normalizedStatus) {
    return {
      success: false,
      status: 400,
      message: "Invalid status.",
    };
  }

  const sql = `
    UPDATE leave_regularisation_requests
    SET
      status = ?,
      approver_comments = ?,
      approver_name = ?,
      approver_employee_id = ?,
      updated_at = NOW()
    WHERE id = ? AND org_id = ?
  `;

  const params = [
    normalizedStatus,
    String(approverComments || "").trim() || null,
    String(approverName || "").trim() || null,
    String(approverId || "").trim() || null,
    id,
    orgId,
  ];

  const [result] = await queryTenant(orgId, sql, params);

  if (!result || result.affectedRows === 0) {
    return {
      success: false,
      status: 404,
      message: "Regularisation request not found.",
    };
  }

  return {
    success: true,
    status: 200,
    message: "Regularisation request updated successfully.",
    data: {
      id,
      status: normalizedStatus,
      approverComments: String(approverComments || "").trim(),
      approverName: String(approverName || "").trim(),
      approverId: String(approverId || "").trim(),
    },
  };
}

async function getRegularisationRequestById({ employeeId, orgId, id }) {
  if (!employeeId || !orgId || !id) {
    return {
      success: false,
      status: 400,
      message: "Employee ID, Org ID and request ID are required.",
    };
  }

  const [rows] = await queryTenant(
    orgId,
    LEAVE_REGULARISATION_QUERIES.GET_REGULARISATION_REQUEST_BY_ID,
    [id, employeeId, orgId],
  );

  return {
    success: true,
    status: 200,
    message: "Regularisation request fetched successfully.",
    data: rows?.[0] || null,
  };
}

async function deleteRegularisationRequest({ employeeId, orgId, id }) {
  if (!employeeId || !orgId || !id) {
    return {
      success: false,
      status: 400,
      message: "Employee ID, Org ID and request ID are required.",
    };
  }

  const [result] = await queryTenant(
    orgId,
    `
      DELETE FROM leave_regularisation_requests
      WHERE id = ? AND org_id = ? AND employee_id = ? AND status = 'Pending'
    `,
    [id, orgId, employeeId],
  );

  if (!result || result.affectedRows === 0) {
    const [rows] = await queryTenant(
      orgId,
      `
        SELECT status
        FROM leave_regularisation_requests
        WHERE id = ? AND org_id = ? AND employee_id = ?
        LIMIT 1
      `,
      [id, orgId, employeeId],
    );

    if (!rows?.length) {
      return {
        success: false,
        status: 404,
        message: "Regularisation request not found.",
      };
    }

    return {
      success: false,
      status: 403,
      message: "Only pending regularisation requests can be deleted.",
    };
  }

  return {
    success: true,
    status: 200,
    message: "Regularisation request deleted successfully.",
    data: { id },
  };
}

module.exports = {
  getEligibleDates,
  submitRegularisation,
  getRegularisationRequests,
  getMyRegularisationRequests,
  updateRegularisationRequest,
  getRegularisationRequestById,
  deleteRegularisationRequest,
};
