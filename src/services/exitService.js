


const { getTenantPoolByOrgId } = require("../db/tenantPoolManager"); // ← your connection logic
const Q = require("../constants/exitQueries");
const exitNoticeSchemaPromises = new Map();

async function ensureExitNoticePeriodSchema(pool, orgId) {
  const key = String(orgId);
  if (!exitNoticeSchemaPromises.has(key)) {
    exitNoticeSchemaPromises.set(
      key,
      pool.query(`
        CREATE TABLE IF NOT EXISTS exit_notice_period_settings (
          org_id BIGINT NOT NULL PRIMARY KEY,
          notice_period_days INT UNSIGNED NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            ON UPDATE CURRENT_TIMESTAMP
        )
      `),
    );
  }

  try {
    await exitNoticeSchemaPromises.get(key);
  } catch (error) {
    exitNoticeSchemaPromises.delete(key);
    throw error;
  }
}

async function getDefaultLwdDays(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  await ensureExitNoticePeriodSchema(pool, orgId);
  const [rows] = await pool.execute(
    "SELECT notice_period_days FROM exit_notice_period_settings WHERE org_id = ? LIMIT 1",
    [orgId],
  );
  if (!rows.length) return null;

  const days = Number(rows[0].notice_period_days);
  if (!Number.isSafeInteger(days) || days < 1 || days > 36500) {
    throw new Error("The configured default notice period is invalid");
  }
  return days;
}

async function setDefaultLwdDays(orgId, days) {
  const pool = await getTenantPoolByOrgId(orgId);
  await ensureExitNoticePeriodSchema(pool, orgId);
  await pool.execute(
    `INSERT INTO exit_notice_period_settings (org_id, notice_period_days)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE notice_period_days = VALUES(notice_period_days)`,
    [orgId, days],
  );
  return days;
}

async function getNextWorkingLwd(pool, orgId, noticePeriodDays) {
  const [dateRows] = await pool.execute(
    "SELECT DATE_FORMAT(DATE_ADD(CURRENT_DATE, INTERVAL ? DAY), '%Y-%m-%d') AS proposed_lwd",
    [noticePeriodDays],
  );
  let proposedLwd = dateRows[0].proposed_lwd;

  while (true) {
    const [year, month, day] = proposedLwd.split("-").map(Number);
    const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const [holidays] = await pool.execute(
      "SELECT 1 FROM holidays WHERE org_id = ? AND `date` = ? LIMIT 1",
      [orgId, proposedLwd],
    );

    if (dayOfWeek !== 0 && holidays.length === 0) {
      return proposedLwd;
    }

    const nextDate = new Date(Date.UTC(year, month - 1, day + 1));
    proposedLwd = [
      nextDate.getUTCFullYear(),
      String(nextDate.getUTCMonth() + 1).padStart(2, "0"),
      String(nextDate.getUTCDate()).padStart(2, "0"),
    ].join("-");
  }
}

async function applyResignation(data) {
  const { orgId, employeeId, reason, otherReason, comment } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  const [rows] = await pool.execute(Q.EXISTS_ACTIVE_REQUEST, [orgId, employeeId]);
  if (rows.length > 0) throw new Error("Active resignation already exists");

  const noticePeriodDays = await getDefaultLwdDays(orgId);
  if (noticePeriodDays === null) {
    throw new Error("The organization has not configured a default notice period");
  }
  const proposedLwd = await getNextWorkingLwd(pool, orgId, noticePeriodDays);

  await pool.execute(Q.INSERT_NEW_REQUEST, [
    orgId, employeeId, reason, otherReason || null, comment || null, proposedLwd
  ]);

  return { success: true, message: "Resignation submitted" };
}

async function requestWithdrawal(data) {
  const { orgId, employeeId, exitId, reason } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  const [result] = await pool.execute(Q.REQUEST_WITHDRAWAL, [
    reason, exitId, orgId, employeeId
  ]);

  if (result.affectedRows === 0) {
    throw new Error("Cannot withdraw — request not found or inactive");
  }

  return { success: true, message: "Withdrawal request sent" };
}
async function employeeProposeClearanceDates(data) {
  const { orgId, employeeId, exitId, ktProposedDate, assetsProposedDate } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  const [result] = await pool.execute(Q.EMPLOYEE_PROPOSE_CLEARANCE_DATES, [
    ktProposedDate || null,
    assetsProposedDate || null,
    exitId,
    orgId,
    employeeId
  ]);

  if (result.affectedRows === 0) {
    throw new Error("Cannot submit — request not found, not resigned, or already proposed");
  }

  return { success: true, message: "Proposed dates submitted successfully" };
}
async function getMyTeamAllRequests(orgId, supervisorId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_MY_TEAM_ALL_REQUESTS, [supervisorId, orgId]);
  return rows;
}

async function getAllOrgExitRequests(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_ALL_ORG_EXIT_REQUESTS, [orgId]);
  return rows;
}

async function getHrResignedClearance(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);

  const [rows] = await pool.execute(`
    SELECT
      id,
      employee_id,
      reason,
      proposed_lwd,
hr_final_lwd,                    -- ← Make sure this is selected      hr_action_at,

      kt_proposed_date,
      assets_proposed_date,
      proposed_dates_submitted_at,

      kt_planned_date,
      assets_return_planned_date,

      kt_completed,
      assets_returned,
      clearance_completed_at,

      hr_rating,
      hr_evaluation_comments

    FROM employee_exit_requests1
    WHERE org_id = ?
      AND final_outcome = 'RESIGNED'
    ORDER BY hr_action_at DESC
  `, [orgId]);

  return rows;
}async function getHrResignedClearance(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);

  const [rows] = await pool.execute(`
    SELECT
      id,
      employee_id,
      reason,
      proposed_lwd,
      final_lwd,
      hr_action_at,

      kt_proposed_date,
      assets_proposed_date,
      proposed_dates_submitted_at,

      kt_planned_date,
      assets_return_planned_date,

      kt_completed,
      assets_returned,
      clearance_completed_at,

      hr_rating,
  hr_evaluation_comments,
  hr_comment,
  hr_final_lwd

    FROM employee_exit_requests1
    WHERE org_id = ?
      AND final_outcome = 'RESIGNED'
    ORDER BY hr_action_at DESC
  `, [orgId]);

  return rows;
}

async function hrUpdateClearanceStatus(data) {
  const { orgId, exitId, ktCompleted, assetsReturned } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  const ktVal = ktCompleted ? 1 : 0;
  const assetsVal = assetsReturned ? 1 : 0;

  const [result] = await pool.execute(Q.HR_UPDATE_CLEARANCE_STATUS, [
    ktVal, assetsVal,
    ktVal, assetsVal,
    exitId, orgId
  ]);

  if (result.affectedRows === 0) {
    throw new Error("Cannot update clearance — request not found or not resigned");
  }

  return { success: true, message: "Clearance status updated" };
}

// Supervisor ────────────── normal action
async function supervisorNormalAction(data) {
  const { orgId, exitId, status, recommendedLwd, comment, actionBy } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  if (status === "REJECTED") {
    await pool.execute(Q.SUPERVISOR_REJECT_FULL, [comment || null, actionBy, exitId, orgId]);
  } else if (status === "APPROVED") {
    await pool.execute(Q.SUPERVISOR_UPDATE_NORMAL, [
      status, recommendedLwd || null, comment || null, actionBy, status, exitId, orgId
    ]);
  } else {
    throw new Error("Invalid supervisor action status. Must be APPROVED or REJECTED");
  }
  return { success: true };
}

// Supervisor ────────────── withdrawal decision
async function supervisorWithdrawalAction(data) {
  const { orgId, exitId, status, comment } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.SUPERVISOR_UPDATE_WITHDRAWAL, [
    status, comment || null, exitId, orgId
  ]);

  return { success: true };
}

// HR ────────────── normal action
async function hrNormalAction(data) {
  const { orgId, exitId, status, finalLwd, comment, actionBy } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.HR_UPDATE_NORMAL, [
    status, finalLwd || null, comment || null, actionBy, exitId, orgId
  ]);

  return { success: true };
}

async function getMyActiveRequest(orgId, employeeId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(`
    SELECT 
      *,
      leave_policy           -- ← make sure this is included
    FROM employee_exit_requests1
    WHERE org_id = ? AND employee_id = ?
    ORDER BY applied_at DESC
    LIMIT 1
  `, [orgId, employeeId]);
  return rows[0] || null;
}

// HR ────────────── final approve resignation
async function hrApproveResignation(data) {
  const { orgId, exitId, hr_final_lwd, comment, leavePolicy, actionBy } = data;   // ← Changed here
  
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.HR_FINAL_APPROVE_RESIGN, [
    hr_final_lwd,                    // ← hr_final_lwd
    comment || null,
    leavePolicy || null, 
    actionBy, 
    hr_final_lwd,                    // ← also set final_lwd = hr_final_lwd (to keep backward compatibility)
    exitId, 
    orgId
  ]);

  return { success: true, message: "Resignation approved" };
}

// HR ────────────── final approve withdrawal
async function hrApproveWithdrawal(data) {
  const { orgId, exitId, comment, actionBy } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.HR_FINAL_APPROVE_WITHDRAW, [
    comment || null, actionBy, exitId, orgId
  ]);

  return { success: true, message: "Withdrawal approved" };
}

// List getters (used by frontend)
async function getSupervisorPending(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_SUPERVISOR_PENDING, [orgId]);
  return rows;
}

async function getSupervisorWithdrawPending(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_SUPERVISOR_WITHDRAW_PENDING, [orgId]);
  return rows;
}

async function getHrPending(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_HR_PENDING, [orgId]);
  return rows;
}

async function getHrWithdrawPending(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_HR_WITHDRAW_PENDING, [orgId]);
  return rows;
}

async function hrSetFinalPlannedDates(data) {
  const { orgId, exitId, ktPlannedDate, assetsPlannedDate } = data;
  const pool = await getTenantPoolByOrgId(orgId);
  await pool.execute(Q.HR_SET_FINAL_PLANNED_DATES, [
    ktPlannedDate || null,
    assetsPlannedDate || null,
    exitId,
    orgId
  ]);
  return { success: true };
}

async function hrSetFinalPlannedDates(data) {
  const { orgId, exitId, ktPlannedDate, assetsPlannedDate } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.HR_SET_FINAL_PLANNED_DATES, [
    ktPlannedDate || null,
    assetsPlannedDate || null,
    exitId,
    orgId
  ]);

  return { success: true };
}
async function hrSetFinalPlannedDates(data) {
  const { orgId, exitId, ktPlannedDate, assetsPlannedDate } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(Q.HR_SET_FINAL_PLANNED_DATES, [
    ktPlannedDate || null,
    assetsPlannedDate || null,
    exitId,
    orgId
  ]);

  return { success: true };
}
async function getMyActiveRequest(orgId, employeeId) {
  const pool = await getTenantPoolByOrgId(orgId);
  const [rows] = await pool.execute(Q.GET_MY_ACTIVE_REQUEST, [orgId, employeeId]);
  return rows[0] || null;
}

// async function saveHrFinalEvaluation(
//   orgId,
//   id,
// hr_final_lwd,           // ← Changed parameter name  hrEvaluationComments
// ) {
//   const pool = await getTenantPoolByOrgId(orgId);

//   await pool.execute(`
//     UPDATE employee_exit_requests1
//     SET
// hr_final_lwd = ?,        
//       hr_rating = ?,
//       hr_evaluation_comments = ?,
//       updated_at = NOW()
//     WHERE id = ?
//       AND org_id = ?
//   `, [
//     hr_final_lwd || null,
//     hr_rating || null,
//    hr_evaluation_comments || null,
//     id,
//     orgId
//   ]);

//   return { success: true };
// }
async function saveHrFinalEvaluation(
  orgId,
  id,
  hr_final_lwd,
  hr_rating,
  hr_evaluation_comments
) {
  const pool = await getTenantPoolByOrgId(orgId);

  await pool.execute(`
    UPDATE employee_exit_requests1
    SET
      hr_final_lwd = ?,
      hr_rating = ?,
      hr_evaluation_comments = ?,
      updated_at = NOW()
    WHERE id = ?
      AND org_id = ?
  `, [
    hr_final_lwd || null,
    hr_rating || null,           // This was causing the integer error
    hr_evaluation_comments || null,
    id,
    orgId
  ]);

  return { success: true };
}
async function directExit(data) {
  const { orgId, employeeId, hr_final_lwd, hr_rating, hr_evaluation_comments, reason, actionBy } = data;
  const pool = await getTenantPoolByOrgId(orgId);

  // 1. Check if employee exists and is active
  const [empCheck] = await pool.execute(
    `SELECT employee_id FROM employees WHERE employee_id = ? AND org_id = ?`,
    [employeeId, orgId]
  );
  if (empCheck.length === 0) throw new Error("Employee not found");

  // 2. Create direct exit record
  const [result] = await pool.execute(`
    INSERT INTO employee_exit_requests1 
    (org_id, employee_id, reason, proposed_lwd, final_lwd, hr_final_lwd,
     hr_status, supervisor_status, final_outcome, is_active,
     hr_action_at, hr_action_by, hr_rating, hr_evaluation_comments)
    VALUES (?, ?, ?, ?, ?, ?, 'APPROVED', 'APPROVED', 'RESIGNED', 0, NOW(), ?, ?, ?)
  `, [
    orgId,
    employeeId,
    reason,
    hr_final_lwd,
    hr_final_lwd,
    hr_final_lwd,
    actionBy,
    hr_rating,
    hr_evaluation_comments || null
  ]);

  const exitId = result.insertId;

  // 3. Mark employee as inactive (adjust table/column as per your schema)
  await pool.execute(`
    UPDATE employees 
    SET status = 'inactive', 
        updated_at = NOW()
    WHERE employee_id = ? AND org_id = ?
  `, [employeeId, orgId]);

  // Optional: Update employee_professional if you have a separate status there
  // await pool.execute(`UPDATE employee_professional SET is_active = 0 WHERE employee_id = ?`, [employeeId]);

  return { exitId, message: "Direct exit completed" };
}

async function getAllActiveEmployees(orgId) {
  const pool = await getTenantPoolByOrgId(orgId);

  const [employees] = await pool.execute(`
    SELECT 
      employee_id, 
      first_name, 
      last_name
    FROM employees 
    WHERE org_id = ? 
      AND (status = 'active' OR status IS NULL OR status = '' OR status = 'Active')
    ORDER BY first_name ASC, last_name ASC
  `, [orgId]);

  return employees;
}
module.exports = {
    directExit,

  getDefaultLwdDays,
  setDefaultLwdDays,
  applyResignation,
  requestWithdrawal,
  supervisorNormalAction,
  supervisorWithdrawalAction,
  hrNormalAction,
  hrApproveResignation,
  hrApproveWithdrawal,
  getSupervisorPending,
  getSupervisorWithdrawPending,
  getHrPending,
  getHrWithdrawPending,
  getMyActiveRequest,
  employeeProposeClearanceDates,
  getHrResignedClearance,
   hrSetFinalPlannedDates,
  hrSetFinalPlannedDates,
  hrUpdateClearanceStatus,
  getMyTeamAllRequests,
  getAllActiveEmployees,

  getAllOrgExitRequests,
    saveHrFinalEvaluation,
};
