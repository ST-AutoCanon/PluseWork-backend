module.exports = {
  GET_SETTINGS: `
    SELECT org_id, mail_domain, email_format, default_quota_mib,
           mailbox_active, auto_provision_enabled, last_connection_test_at,
           last_successful_connection_test_at,
           last_connection_test_status, last_connection_test_message, updated_at
    FROM organization_mail_settings
    WHERE org_id = ?
    LIMIT 1
  `,

  UPSERT_SETTINGS: `
    INSERT INTO organization_mail_settings
      (org_id, mail_domain, email_format, default_quota_mib,
       mailbox_active, auto_provision_enabled, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      mail_domain = VALUES(mail_domain),
      email_format = VALUES(email_format),
      default_quota_mib = VALUES(default_quota_mib),
      mailbox_active = VALUES(mailbox_active),
      auto_provision_enabled = VALUES(auto_provision_enabled),
      updated_by = VALUES(updated_by)
  `,

  RECORD_CONNECTION_TEST: `
    INSERT INTO organization_mail_settings
      (org_id, last_connection_test_at, last_connection_test_status,
       last_connection_test_message)
    VALUES (?, NOW(), ?, ?)
    ON DUPLICATE KEY UPDATE
      last_connection_test_at = NOW(),
      last_connection_test_status = VALUES(last_connection_test_status),
      last_connection_test_message = VALUES(last_connection_test_message),
      last_successful_connection_test_at = IF(
        VALUES(last_connection_test_status) = 'success', NOW(),
        last_successful_connection_test_at
      )
  `,

  LIST_EMPLOYEES: `
    SELECT e.employee_id, e.org_id, e.first_name, e.middle_name, e.last_name,
           e.email, e.status, e.mail_enabled, e.mailbox_email,
           e.mailbox_email_verified, e.mail_oidc_sub, pr.role,
           pr.department_id, d.name AS department,
           ep.alternate_email AS personal_email,
           p.id AS provisioning_id, p.requested_email AS provisioning_email,
           p.status AS provisioning_status, p.attempt_count,
           p.error_code AS provisioning_error_code,
           p.error_message AS provisioning_error_message,
           p.mailcow_created
    FROM employees e
    LEFT JOIN employee_professional pr ON pr.employee_id = e.employee_id
    LEFT JOIN departments d ON d.id = pr.department_id
    LEFT JOIN employee_personal ep ON ep.employee_id = e.employee_id
    LEFT JOIN employee_mail_provisioning p ON p.employee_id = e.employee_id
    WHERE e.org_id = ? AND e.status = 'Active'
      AND e.employee_id > ?
      AND LOWER(COALESCE(pr.role, '')) NOT IN ('superadmin', 'common_login', 'commonlogin')
    ORDER BY e.employee_id
    LIMIT 500
  `,

  GET_EMPLOYEE_FOR_UPDATE: `
    SELECT e.employee_id, e.org_id, e.first_name, e.middle_name, e.last_name,
           e.email, e.status, e.mail_enabled, e.mailbox_email,
           e.mailbox_email_verified, e.mail_oidc_sub, pr.role
    FROM employees e
    JOIN employee_professional pr ON pr.employee_id = e.employee_id
    WHERE e.employee_id = ? AND e.org_id = ?
    LIMIT 1 FOR UPDATE
  `,

  GET_EMPLOYEE: `
    SELECT e.employee_id, e.org_id, e.first_name, e.middle_name, e.last_name,
           e.email, e.status, e.mail_enabled, e.mailbox_email,
           e.mailbox_email_verified, e.mail_oidc_sub, pr.role
    FROM employees e
    JOIN employee_professional pr ON pr.employee_id = e.employee_id
    WHERE e.employee_id = ? AND e.org_id = ?
    LIMIT 1
  `,

  LIST_OCCUPIED_EMAILS: `
    SELECT employee_id, email, mailbox_email
    FROM employees
    WHERE org_id = ?
  `,

  LIST_EMAIL_ALIASES: `
    SELECT employee_id, alias_email AS email
    FROM employee_email_aliases
  `,

  FIND_EMAIL_OWNER: `
    SELECT employee_id
    FROM employees
    WHERE org_id = ? AND employee_id <> ?
      AND (
        LOWER(email) = LOWER(?)
        OR LOWER(mailbox_email) = LOWER(?)
      )

    UNION ALL

    SELECT employee_id
    FROM employee_email_aliases
    WHERE employee_id <> ?
      AND LOWER(alias_email) = LOWER(?)

    LIMIT 1
  `,

  FIND_PROPOSED_EMAIL_OWNER: `
    SELECT employee_id FROM employee_mail_provisioning
    WHERE employee_id <> ? AND LOWER(requested_email) = LOWER(?)
      AND status NOT IN ('cancelled', 'unlinked')
    LIMIT 1
  `,

  GET_JOB_FOR_EMPLOYEE: `
    SELECT id, employee_id, requested_email, status, mailcow_created,
           attempt_count, error_code, error_message, mailcow_http_status,
           created_at, updated_at
    FROM employee_mail_provisioning
    WHERE employee_id = ? LIMIT 1 FOR UPDATE
  `,

  CREATE_JOB_IF_MISSING: `
    INSERT IGNORE INTO employee_mail_provisioning
      (employee_id, requested_email, previous_hrms_email, status, initiated_by)
    VALUES (?, ?, ?, 'queued', ?)
  `,

  GET_JOB_FOR_UPDATE: `
    SELECT id, employee_id, requested_email, previous_hrms_email, status,
           attempt_count, mailcow_created, mailcow_http_status, updated_at
    FROM employee_mail_provisioning
    WHERE employee_id = ?
    LIMIT 1 FOR UPDATE
  `,

  START_JOB: `
    UPDATE employee_mail_provisioning
    SET requested_email = ?, previous_hrms_email = ?, status = 'provisioning',
        attempt_count = attempt_count + 1, error_code = NULL,
        error_message = NULL, initiated_by = ?, updated_at = NOW()
    WHERE id = ?
  `,

  UPDATE_JOB_RESULT: `
    UPDATE employee_mail_provisioning
    SET status = ?, mailcow_created = ?, mailcow_http_status = ?,
        error_code = ?, error_message = ?, updated_at = NOW()
    WHERE id = ?
  `,

  UPDATE_PROPOSED_EMAIL: `
    UPDATE employee_mail_provisioning
    SET requested_email = ?, status = 'queued', error_code = NULL,
        error_message = NULL, initiated_by = ?, updated_at = NOW()
    WHERE employee_id = ? AND mailcow_created = 0
      AND status IN ('queued', 'failed', 'cancelled')
  `,

  CANCEL_PENDING_JOB: `
    UPDATE employee_mail_provisioning
    SET status = 'cancelled', error_code = NULL,
        error_message = 'Cancelled by administrator.', updated_at = NOW()
    WHERE employee_id = ? AND mailcow_created = 0
      AND status IN ('queued', 'failed')
  `,

  DISABLE_EMPLOYEE_MAIL: `
    UPDATE employees SET mail_enabled = 0
    WHERE employee_id = ? AND org_id = ? AND mail_enabled = 1
      AND mailbox_email IS NOT NULL
  `,

  SET_EMPLOYEE_MAIL_VERIFICATION: `
    UPDATE employees SET mailbox_email_verified = ?
    WHERE employee_id = ? AND org_id = ? AND mailbox_email = ?
      AND mailbox_email IS NOT NULL
  `,

  LINK_EMPLOYEE_MAIL: `
    UPDATE employees SET mail_enabled = 1
    WHERE employee_id = ? AND org_id = ? AND mailbox_email = ?
      AND mail_enabled = 0 AND mailbox_email_verified = 1
  `,

  ENABLE_PROVISIONING_JOB: `
    UPDATE employee_mail_provisioning SET status = 'enabled', updated_at = NOW()
    WHERE employee_id = ? AND mailcow_created = 1 AND status = 'unlinked'
  `,

  MARK_JOB_UNLINKED: `
    UPDATE employee_mail_provisioning
    SET status = 'unlinked', updated_at = NOW()
    WHERE employee_id = ? AND mailcow_created = 1
  `,

  INSERT_EVENT: `
    INSERT INTO employee_mail_provisioning_events
      (provisioning_id, operation, requested_email, status,
       mailcow_http_status, error_code, safe_message, initiated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `,

  INSERT_EMAIL_ALIAS: `
    INSERT IGNORE INTO employee_email_aliases (alias_email, employee_id)
    VALUES (?, ?)
  `,

  UPDATE_EMPLOYEE_MAIL_IDENTITY: `
    UPDATE employees
    SET email = ?, mailbox_email = ?, mail_enabled = 1,
        mailbox_email_verified = ?,
        mail_oidc_sub = COALESCE(mail_oidc_sub, UUID())
    WHERE employee_id = ? AND org_id = ? AND status = 'Active'
  `,

  LIST_PROVISIONING_EVENTS: `
    SELECT ev.id, ev.provisioning_id, ev.operation, ev.requested_email,
           ev.status, ev.mailcow_http_status, ev.error_code,
           ev.safe_message, ev.initiated_by, ev.created_at
    FROM employee_mail_provisioning_events ev
    JOIN employee_mail_provisioning p ON p.id = ev.provisioning_id
    WHERE p.employee_id = ?
    ORDER BY ev.created_at DESC, ev.id DESC
    LIMIT 30
  `,
};
