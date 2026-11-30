const masterDb = require("../config");
const { getTenantPoolByOrgId } = require("../db/tenantPoolManager");
const queries = require("../constants/queries");

async function resetEmployeePassword(
  resetToken,
  hashedPassword,
  dependencies = {},
) {
  const master = dependencies.masterDb || masterDb;
  const resolveTenant =
    dependencies.getTenantPoolByOrgId || getTenantPoolByOrgId;
  const [masterRows] = await master.execute(
    "SELECT org_id FROM password_reset_tokens WHERE token = ? LIMIT 1",
    [resetToken],
  );
  if (!masterRows.length) return null;

  const orgId = masterRows[0].org_id;
  const tenant = await resolveTenant(orgId);
  const connection = await tenant.getConnection();
  try {
    await connection.beginTransaction();
    const [tokenRows] = await connection.execute(queries.VERIFY_RESET_TOKEN, [
      resetToken,
      orgId,
    ]);
    const token = tokenRows[0];
    if (!token) {
      await connection.rollback();
      return null;
    }

    let employeeId = token.employee_id;
    if (!employeeId) {
      const [matches] = await connection.execute(
        queries.GET_ACTIVE_EMPLOYEE_BY_EMAIL,
        [token.email, orgId],
      );
      if (matches.length !== 1) {
        const error = new Error(
          "The reset token does not identify exactly one active employee.",
        );
        error.code = "RESET_EMPLOYEE_NOT_UNIQUE";
        throw error;
      }
      employeeId = matches[0].employee_id;
    }
    const [update] = await connection.execute(
      queries.UPDATE_EMPLOYEE_PASSWORD,
      [hashedPassword, employeeId, orgId],
    );
    if (update.affectedRows !== 1) {
      const error = new Error(
        "The employee account could not be updated in the token's tenant.",
      );
      error.code = "RESET_EMPLOYEE_NOT_UPDATED";
      throw error;
    }

    const [consumed] = await connection.execute(queries.DELETE_RESET_TOKEN, [
      resetToken,
      orgId,
    ]);
    if (consumed.affectedRows !== 1) {
      const error = new Error("The reset token could not be consumed.");
      error.code = "RESET_TOKEN_CONSUME_FAILED";
      throw error;
    }
    await connection.commit();

    try {
      await master.execute(queries.DELETE_RESET_TOKEN_MASTER, [
        resetToken,
        orgId,
      ]);
    } catch {
      // The tenant token was consumed in the committed password transaction, so
      // a stale master index cannot make the token reusable.
    }
    return { orgId, employeeId };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { resetEmployeePassword };
