module.exports = {
  GET_EMPLOYEE_BY_EMAIL: `SELECT *
  FROM employees e
  WHERE (LOWER(e.email) = LOWER(?)
    OR EXISTS (SELECT 1 FROM employee_email_aliases a WHERE a.employee_id = e.employee_id AND LOWER(a.alias_email) = LOWER(?)))
    AND e.status = 'Active'
  LIMIT 2;
  `,
  SAVE_RESET_TOKEN: `
  INSERT INTO password_resets (email, token, expiry_time, org_id, employee_id)
  VALUES (?, ?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE 
    token = VALUES(token), 
    expiry_time = VALUES(expiry_time),
    org_id = VALUES(org_id),
    employee_id = VALUES(employee_id)
`,
  SAVE_RESET_TOKEN_MASTER: `
  INSERT INTO password_reset_tokens (token, org_id, created_at)
  VALUES (?, ?, NOW())
  ON DUPLICATE KEY UPDATE
    created_at = VALUES(created_at)
`,
  VERIFY_RESET_TOKEN: `
  SELECT email, employee_id
  FROM password_resets 
  WHERE token = ? AND org_id = ? AND expiry_time > NOW()
  LIMIT 1 FOR UPDATE;
  `,
  UPDATE_EMPLOYEE_PASSWORD: `
    UPDATE employees 
    SET password = ? 
    WHERE employee_id = ? AND org_id = ? AND status = 'Active';
  `,
  GET_ACTIVE_EMPLOYEE_BY_EMAIL: `
    SELECT employee_id FROM employees
    WHERE LOWER(email) = LOWER(?) AND org_id = ? AND status = 'Active'
    LIMIT 2
  `,
  DELETE_RESET_TOKEN: `DELETE FROM password_resets WHERE token = ? AND org_id = ?`,
  DELETE_RESET_TOKEN_MASTER: `DELETE FROM password_reset_tokens WHERE token = ? AND org_id = ?`,

  ADD_DEPARTMENT:
    "INSERT INTO departments (name, icon, org_id) VALUES (?, ?, ?)",
  GET_DEPARTMENTS: "SELECT * FROM departments WHERE org_id = ?",

  GET_HOLIDAYS: `
    SELECT 
    DATE_FORMAT(date,'%Y-%m-%d') AS date,
    date, 
    occasion, 
    type FROM holidays
     WHERE org_id = ?
       AND date >= CONCAT(YEAR(CURDATE()), '-01-01')
     ORDER BY date
  `,
  INSERT_HOLIDAYS_UPSERT:
    "INSERT INTO holidays (org_id, `date`, `occasion`, `type`) VALUES ? ON DUPLICATE KEY UPDATE occasion = VALUES(occasion), type = VALUES(type)",

  DELETE_HOLIDAYS_BY_YEARS: (yearCount) => {
    if (!yearCount || yearCount <= 0) {
      throw new Error("yearCount must be a positive integer");
    }
    const placeholders = new Array(yearCount).fill("?").join(",");
    return `DELETE FROM holidays WHERE org_id = ? AND YEAR(\`date\`) IN (${placeholders})`;
  },

  DELETE_HOLIDAYS_CURRENT_YEAR:
    "DELETE FROM holidays WHERE org_id = ? AND YEAR(`date`) = YEAR(CURDATE())",
};
