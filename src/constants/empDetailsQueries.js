module.exports = {
  GET_DEPARTMENT_ID_BY_NAME: `
    SELECT id FROM departments WHERE name = ?
  `,

  SELECT_ORG_FOR_UPDATE: `
    SELECT id, employee_prefix, employee_counter, no_employees, name
    FROM organizations
    WHERE id = ?
    FOR UPDATE
  `,

  UPDATE_ORG_COUNTER: `
    UPDATE organizations
    SET employee_counter = ?
    WHERE id = ?
  `,

  ADD_EMPLOYEE_CORE: `
    INSERT INTO employees (
      employee_id, suffix, first_name, middle_name, last_name, email, personal_email, password, phone_number, dob, org_id, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', NOW(), NOW())
  `,

  UPDATE_EMPLOYEE_CORE: `
    UPDATE employees
    SET first_name = ?, middle_name = ?, last_name = ?, email = ?, phone_number = ?, dob = ?
    WHERE employee_id = ?
  `,

  ADD_EMPLOYEE_PERSONAL: `
    INSERT INTO employee_personal (
    employee_id, address, father_name, mother_name,
    gender, marital_status, spouse_name, spouse_dob, spouse_gov_doc_url, marriage_date,
    aadhaar_number, aadhaar_doc_url, pan_number, pan_doc_url,
    passport_number, passport_doc_url, driving_license_number, 
    driving_license_doc_url, voter_id, voter_id_doc_url, 
    uan_number, pf_number, esi_number, photo_url,
    alternate_email, alternate_number, blood_group, emergency_contact_person,
    emergency_name, emergency_number,
    father_dob, father_gov_doc_url,
    mother_dob, mother_gov_doc_url,
    child1_name, child1_dob, child1_gov_doc_url,
    child2_name, child2_dob, child2_gov_doc_url,
    child3_name, child3_dob, child3_gov_doc_url
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `,
  UPDATE_EMPLOYEE_PERSONAL: `
    UPDATE employee_personal
       SET address               = ?,
           father_name           = ?,
           mother_name           = ?,
           gender                = ?,
           marital_status        = ?,
           spouse_name           = ?,
           spouse_dob            = ?,
           spouse_gov_doc_url    = ?,
           marriage_date         = ?,
           aadhaar_number        = ?,
           aadhaar_doc_url       = ?,
           pan_number            = ?,
           pan_doc_url           = ?,
           passport_number       = ?,
           passport_doc_url      = ?,
           driving_license_number= ?,
           driving_license_doc_url= ?,
           voter_id              = ?,
           voter_id_doc_url      = ?,
           uan_number            = ?,
           pf_number             = ?,
           esi_number            = ?,
           photo_url             = ?,
           alternate_email       = ?,
           alternate_number      = ?,
           blood_group           = ?,
           emergency_contact_person = ?,
           emergency_name        = ?,
           emergency_number      = ?,
           father_dob            = ?,
           father_gov_doc_url    = ?,
           mother_dob            = ?,
           mother_gov_doc_url    = ?,
           child1_name           = ?,
           child1_dob            = ?,
           child1_gov_doc_url    = ?,
           child2_name           = ?,
           child2_dob            = ?,
           child2_gov_doc_url    = ?,
           child3_name           = ?,
           child3_dob            = ?,
           child3_gov_doc_url    = ?
     WHERE employee_id          = ?
  `,

  ADD_EMPLOYEE_EDU: `
    INSERT INTO employee_education (
      employee_id,
      tenth_institution, tenth_year, tenth_board, tenth_score, tenth_cert_url,
      twelfth_institution, twelfth_year, twelfth_board, twelfth_score, twelfth_cert_url,
      ug_institution, ug_year, ug_board, ug_score, ug_cert_url,
      pg_institution, pg_year, pg_board, pg_score, pg_cert_url
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `,
  UPDATE_EMPLOYEE_EDU: `
    UPDATE employee_education
    SET tenth_institution  = ?,
      tenth_year  = ?,
      tenth_board = ?, 
      tenth_score = ?, 
      tenth_cert_url = ?,
      twelfth_institution = ?, 
      twelfth_year = ?, 
      twelfth_board = ?, 
      twelfth_score = ?, 
      twelfth_cert_url = ?,
      ug_institution = ?, 
      ug_year = ?, 
      ug_board = ?, 
      ug_score = ?, 
      ug_cert_url = ?,
      pg_institution = ?, 
      pg_year = ?, 
      pg_board = ?, 
      pg_score = ?, 
      pg_cert_url = ?
     WHERE employee_id  = ?
  `,

  ADD_EMPLOYEE_ADDITIONAL_CERT: `
  INSERT INTO employee_additional_certs
    (employee_id, cert_name, institution, year, file_urls)
  VALUES (?, ?, ?, ?, ?)
`,

  DELETE_EMPLOYEE_ADDITIONAL_CERTS: `
  DELETE FROM employee_additional_certs WHERE employee_id = ?
`,

  ADD_EMPLOYEE_PRO: `
  INSERT INTO employee_professional (
    employee_id,
    employee_type,
    joining_date,
    role,
    department_id,
    sub_org_id,
    position,
    work_location_id,
    work_location_detail,
    supervisor_id,
    salary,
    total_experience_months,
    total_experience_text,
    resume_url
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`,

  UPDATE_EMPLOYEE_PRO: `
  UPDATE employee_professional
     SET employee_type = ?,
         joining_date = ?,
         role = ?,
         department_id = ?,
         sub_org_id = ?,
         position = ?,
         work_location_id = ?,
         work_location_detail = ?,
         supervisor_id = ?,
         salary = ?,
         total_experience_months = ?,
         total_experience_text = ?,
         resume_url = ?
   WHERE employee_id = ?
`,

  ADD_EMPLOYEE_EXP: `
  INSERT INTO employee_experience (
    employee_id, company, designation, start_date, end_date, doc_url
  ) VALUES (?, ?, ?, ?, ?, ?)
`,

  DELETE_EMPLOYEE_EXP: `
  DELETE FROM employee_experience WHERE employee_id = ?;
`,

  ADD_EMPLOYEE_OTHER_DOC: `
  INSERT INTO employee_documents (employee_id, other_doc_url)
  VALUES (?, ?)
`,

  DELETE_EMPLOYEE_OTHER_DOCS: `
  DELETE FROM employee_documents
   WHERE employee_id = ?
`,

  ADD_EMPLOYEE_BANK: `
    INSERT INTO employee_bank_details (
      employee_id, employee_name, bank_name, account_number, ifsc_code, branch_name
    ) VALUES (?, ?, ?, ?, ?, ?)
  `,
  UPDATE_EMPLOYEE_BANK: `
    UPDATE employee_bank_details
       SET employee_name  = ?,
           bank_name      = ?,
           account_number = ?,
           ifsc_code      = ?,
           branch_name    = ?
     WHERE employee_id   = ?
  `,

  GET_FULL_EMPLOYEE: `
SELECT
  e.employee_id,
  e.first_name,
  e.middle_name,
  e.last_name,
  e.email,
  e.mailbox_email,
  e.mail_enabled,
  e.mailbox_email_verified,
  DATE_FORMAT(e.dob,'%Y-%m-%d')       AS dob,
  e.phone_number,

  -- personal
  p.address, p.father_name, p.mother_name, p.gender,
  p.marital_status, p.spouse_name, DATE_FORMAT(p.spouse_dob, '%Y-%m-%d') AS spouse_dob,
  p.spouse_gov_doc_url, DATE_FORMAT(p.marriage_date,'%Y-%m-%d') AS marriage_date, 
  p.insurance_doc, p.form16_part_a_doc, p.form16_part_b_doc,
  p.aadhaar_number, p.aadhaar_doc_url,
  p.pan_number, p.pan_doc_url,
  p.passport_number, p.passport_doc_url,
  p.driving_license_number, p.driving_license_doc_url,
  p.voter_id, p.voter_id_doc_url,
  p.uan_number, p.pf_number, p.esi_number, p.photo_url,
  p.alternate_email, p.alternate_number, p.blood_group, p.emergency_contact_person,
  p.emergency_name, p.emergency_number,
  DATE_FORMAT(p.father_dob, '%Y-%m-%d') AS father_dob, p.father_gov_doc_url,
  DATE_FORMAT(p.mother_dob, '%Y-%m-%d') AS mother_dob, p.mother_gov_doc_url,
  p.child1_name, DATE_FORMAT(p.child1_dob, '%Y-%m-%d') AS child1_dob, p.child1_gov_doc_url,
  p.child2_name, DATE_FORMAT(p.child2_dob, '%Y-%m-%d') AS child2_dob, p.child2_gov_doc_url,
  p.child3_name, DATE_FORMAT(p.child3_dob, '%Y-%m-%d') AS child3_dob, p.child3_gov_doc_url,

  -- education
  ed.tenth_institution, ed.tenth_year, ed.tenth_board, ed.tenth_score, ed.tenth_cert_url,
  ed.twelfth_institution, ed.twelfth_year, ed.twelfth_board, ed.twelfth_score, ed.twelfth_cert_url,
  ed.ug_institution, ed.ug_year, ed.ug_board, ed.ug_score, ed.ug_cert_url,
  ed.pg_institution, ed.pg_year, ed.pg_board, ed.pg_score, ed.pg_cert_url,

  (
  SELECT JSON_ARRAYAGG(
    JSON_OBJECT(
      'name', ac.cert_name,
      'institution', ac.institution,
      'year', ac.year,
      'files',
        CASE
          WHEN ac.file_urls IS NULL THEN JSON_ARRAY()
          WHEN JSON_VALID(ac.file_urls) THEN CAST(ac.file_urls AS JSON)
          ELSE JSON_ARRAY(ac.file_urls) -- fallback for legacy single string
        END
    )
  )
  FROM employee_additional_certs ac
  WHERE ac.employee_id = e.employee_id
) AS additional_certs,


  -- professional
  pr.sub_org_id, pr.employee_type,
  DATE_FORMAT(pr.joining_date,'%Y-%m-%d') AS joining_date,
  pr.role, pr.department_id, d.name AS department,
  pr.position, pr.supervisor_id,
  pr.work_location_id,
  wl.name AS work_location,
  pr.work_location_detail,
  CONCAT(sup.first_name,' ',sup.last_name) AS supervisor_name,
  pr.salary, pr.total_experience_months, pr.total_experience_text, pr.resume_url,

  -- bank
  bd.bank_name, bd.account_number, bd.ifsc_code, bd.branch_name,

  (
  SELECT JSON_ARRAYAGG(
    JSON_OBJECT(
      'company', exp.company,
      'role',    exp.designation,
      'start_date', DATE_FORMAT(exp.start_date,'%Y-%m-%d'),
      'end_date',   DATE_FORMAT(exp.end_date,'%Y-%m-%d'),
      'files',
        CASE
          WHEN exp.doc_url IS NULL THEN JSON_ARRAY()
          WHEN JSON_VALID(exp.doc_url) THEN CAST(exp.doc_url AS JSON)
          ELSE JSON_ARRAY(exp.doc_url)
        END
    )
  )
  FROM (
  SELECT employee_id, company, designation, start_date, end_date, doc_url
  FROM employee_experience
  WHERE employee_id = e.employee_id
  ORDER BY start_date
) exp
) AS experience,


  -- other docs
  (
    SELECT JSON_ARRAYAGG(doc.other_doc_url)
    FROM employee_documents doc
    WHERE doc.employee_id = e.employee_id
  ) AS other_docs

FROM employees e
LEFT JOIN employee_personal      p   ON e.employee_id = p.employee_id
LEFT JOIN employee_education     ed  ON e.employee_id = ed.employee_id
LEFT JOIN employee_professional  pr  ON e.employee_id = pr.employee_id
LEFT JOIN employee_bank_details  bd  ON e.employee_id = bd.employee_id
LEFT JOIN departments            d   ON pr.department_id = d.id
LEFT JOIN work_locations         wl  ON pr.work_location_id = wl.id
LEFT JOIN employees              sup ON pr.supervisor_id = sup.employee_id

WHERE e.employee_id = ?
`,

  CHECK_EMAIL: `
SELECT employee_id 
  FROM employees 
 WHERE email = ?
 LIMIT 1
`,
  CHECK_PERSONAL_EMAIL: `
SELECT employee_id FROM employees
 WHERE LOWER(email) = LOWER(?) OR LOWER(COALESCE(personal_email, '')) = LOWER(?)
 UNION ALL
SELECT employee_id FROM employee_email_aliases WHERE LOWER(alias_email) = LOWER(?)
 LIMIT 1
`,
  CHECK_PERSONAL_DUP: `
SELECT employee_id 
  FROM employee_personal 
 WHERE aadhaar_number = ? OR pan_number = ?
 LIMIT 1
`,

  CHECK_EMAIL_UPDATE: `
SELECT employee_id
  FROM employees
 WHERE email = ?
   AND employee_id != ?
 LIMIT 1
`,
  CHECK_PERSONAL_DUP_UPDATE: `
SELECT employee_id
  FROM employee_personal
 WHERE (aadhaar_number = ? OR pan_number = ?)
   AND employee_id != ?
 LIMIT 1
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

  GET_ALL_EMPLOYEES: `
  SELECT
    e.employee_id,
    CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name) AS name,
    e.email,
    e.mailbox_email,
    e.mail_enabled,
    e.mailbox_email_verified,
    DATE_FORMAT(e.dob, '%Y-%m-%d') AS dob,
    e.phone_number,
    e.status,

    p.address,
    p.father_name,
    p.mother_name,
    p.gender,
    p.marital_status,
    p.spouse_name,
    DATE_FORMAT(p.spouse_dob, '%Y-%m-%d') AS spouse_dob,
    p.spouse_gov_doc_url,
    DATE_FORMAT(p.marriage_date, '%Y-%m-%d') AS marriage_date,
    p.aadhaar_number, p.aadhaar_doc_url,
    p.pan_number, p.pan_doc_url,
    p.passport_number, p.passport_doc_url,
    p.driving_license_number, p.driving_license_doc_url,
    p.voter_id, p.voter_id_doc_url,
    p.uan_number, p.pf_number, p.esi_number, p.photo_url,
    p.alternate_email, p.alternate_number, p.blood_group, p.emergency_contact_person,
    p.emergency_name, p.emergency_number,
    DATE_FORMAT(p.father_dob, '%Y-%m-%d') AS father_dob, p.father_gov_doc_url,
    DATE_FORMAT(p.mother_dob, '%Y-%m-%d') AS mother_dob, p.mother_gov_doc_url,
    p.child1_name, DATE_FORMAT(p.child1_dob, '%Y-%m-%d') AS child1_dob, p.child1_gov_doc_url,
    p.child2_name, DATE_FORMAT(p.child2_dob, '%Y-%m-%d') AS child2_dob, p.child2_gov_doc_url,
    p.child3_name, DATE_FORMAT(p.child3_dob, '%Y-%m-%d') AS child3_dob, p.child3_gov_doc_url,
    p.photo_url,

    ed.tenth_institution,
    ed.tenth_year,
    ed.tenth_board,
    ed.tenth_score,
    ed.tenth_cert_url,
    ed.twelfth_institution,
    ed.twelfth_year,
    ed.twelfth_board,
    ed.twelfth_score,
    ed.twelfth_cert_url,
    ed.ug_institution,
    ed.ug_year,
    ed.ug_board,
    ed.ug_score,
    ed.ug_cert_url,
    ed.pg_institution,
    ed.pg_year,
    ed.pg_board,
    ed.pg_score,
    ed.pg_cert_url,

    (
      SELECT JSON_ARRAYAGG(
        JSON_OBJECT(
          'name', ac.cert_name,
          'institution', ac.institution,
          'year', ac.year,
          'files',
            CASE
              WHEN ac.file_urls IS NULL THEN JSON_ARRAY()
              WHEN JSON_VALID(ac.file_urls) THEN CAST(ac.file_urls AS JSON)
              ELSE JSON_ARRAY(ac.file_urls)
            END
        )
      )
      FROM employee_additional_certs ac
      WHERE ac.employee_id = e.employee_id
    ) AS additional_certs,

    pr.sub_org_id,
    so.name AS sub_org_name,
    pr.employee_type,
    DATE_FORMAT(pr.joining_date,'%Y-%m-%d') AS joining_date,
    pr.role,
    d.name AS department,
    pr.position,
    pr.supervisor_id,
    CONCAT(sup.first_name,' ',sup.last_name) AS supervisor_name,
    pr.work_location_id,
    wl.name AS work_location,
    pr.work_location_detail,
    pr.salary,
    pr.total_experience_months, 
    pr.total_experience_text,
    pr.resume_url,

    bd.bank_name,
    bd.account_number,
    bd.ifsc_code,
    bd.branch_name,

    exp.exp_json AS experience,
    docs.docs_json AS other_docs,
    exit_req.hr_final_lwd

  FROM employees e
  LEFT JOIN employee_personal p    
    ON e.employee_id = p.employee_id
  LEFT JOIN employee_education ed  
    ON e.employee_id = ed.employee_id
  LEFT JOIN employee_professional pr
    ON e.employee_id = pr.employee_id
  LEFT JOIN sub_orgs so
    ON pr.sub_org_id = so.id
  LEFT JOIN departments d        
    ON pr.department_id = d.id
  LEFT JOIN employee_bank_details bd 
    ON e.employee_id = bd.employee_id
  LEFT JOIN employees sup 
    ON pr.supervisor_id = sup.employee_id
  LEFT JOIN work_locations wl
    ON pr.work_location_id = wl.id

  LEFT JOIN (
    SELECT employee_id,
           JSON_ARRAYAGG(
             JSON_OBJECT(
               'company', company,
               'designation', designation,
               'start_date', DATE_FORMAT(start_date, '%Y-%m-%d'),
               'end_date', DATE_FORMAT(end_date, '%Y-%m-%d'),
               'doc_url',
                 CASE
                   WHEN doc_url IS NULL THEN JSON_ARRAY()
                   WHEN JSON_VALID(doc_url) THEN CAST(doc_url AS JSON)
                   ELSE JSON_ARRAY(doc_url)
                 END
             )
           ) AS exp_json
    FROM employee_experience
    GROUP BY employee_id
  ) exp ON e.employee_id = exp.employee_id

  LEFT JOIN (
    SELECT employee_id,
           JSON_ARRAYAGG(other_doc_url) AS docs_json
    FROM employee_documents
    GROUP BY employee_id
  ) docs ON e.employee_id = docs.employee_id

  LEFT JOIN (
    SELECT t1.employee_id, t1.hr_final_lwd
    FROM employee_exit_requests1 t1
    INNER JOIN (
      SELECT employee_id, MAX(id) AS latest_id
      FROM employee_exit_requests1
      GROUP BY employee_id
    ) t2 
    ON t1.employee_id COLLATE utf8mb4_0900_ai_ci 
     = t2.employee_id COLLATE utf8mb4_0900_ai_ci 
    AND t1.id = t2.latest_id
  ) exit_req ON e.employee_id COLLATE utf8mb4_0900_ai_ci 
     = exit_req.employee_id COLLATE utf8mb4_0900_ai_ci

  WHERE 1=1
  AND e.org_id = ?
`,

  SEARCH_EMPLOYEES: `
  SELECT
    e.employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS name,
    e.email,
    DATE_FORMAT(e.dob, '%Y-%m-%d')            AS dob,
    e.phone_number,
    e.status,

    p.address,
    p.father_name,
    p.mother_name,
    p.gender,
    p.marital_status,
    p.spouse_name,
    DATE_FORMAT(p.spouse_dob, '%Y-%m-%d') AS spouse_dob,
    p.spouse_gov_doc_url,
    DATE_FORMAT(p.marriage_date, '%Y-%m-%d')  AS marriage_date,
    p.aadhaar_number, p.aadhaar_doc_url,
  p.pan_number, p.pan_doc_url,
  p.passport_number, p.passport_doc_url,
  p.driving_license_number, p.driving_license_doc_url,
  p.voter_id, p.voter_id_doc_url,
  p.uan_number, p.pf_number, p.esi_number, p.photo_url,
  p.alternate_email, p.alternate_number, p.blood_group, p.emergency_contact_person,
  p.emergency_name, p.emergency_number,
  DATE_FORMAT(p.father_dob, '%Y-%m-%d') AS father_dob, p.father_gov_doc_url,
  DATE_FORMAT(p.mother_dob, '%Y-%m-%d') AS mother_dob, p.mother_gov_doc_url,
  p.child1_name, DATE_FORMAT(p.child1_dob, '%Y-%m-%d') AS child1_dob, p.child1_gov_doc_url,
  p.child2_name, DATE_FORMAT(p.child2_dob, '%Y-%m-%d') AS child2_dob, p.child2_gov_doc_url,
  p.child3_name, DATE_FORMAT(p.child3_dob, '%Y-%m-%d') AS child3_dob, p.child3_gov_doc_url,
    p.photo_url,

    ed.tenth_institution,
    ed.tenth_year,
    ed.tenth_board,
    ed.tenth_score,
    ed.tenth_cert_url,
    ed.twelfth_institution,
    ed.twelfth_year,
    ed.twelfth_board,
    ed.twelfth_score,
    ed.twelfth_cert_url,
    ed.ug_institution,
    ed.ug_year,
    ed.ug_board,
    ed.ug_score,
    ed.ug_cert_url,
    ed.pg_institution,
    ed.pg_year,
    ed.pg_board,
    ed.pg_score,
    ed.pg_cert_url,

    (
  SELECT JSON_ARRAYAGG(
    JSON_OBJECT(
      'name', ac.cert_name,
      'institution', ac.institution,
      'year', ac.year,
      'files',
        CASE
          WHEN ac.file_urls IS NULL THEN JSON_ARRAY()
          WHEN JSON_VALID(ac.file_urls) THEN CAST(ac.file_urls AS JSON)
          ELSE JSON_ARRAY(ac.file_urls) -- fallback for legacy single string
        END
    )
  )
  FROM employee_additional_certs ac
  WHERE ac.employee_id = e.employee_id
) AS additional_certs,

    pr.sub_org_id,
    so.name AS sub_org_name,
    pr.employee_type,
    DATE_FORMAT(pr.joining_date,'%Y-%m-%d') AS joining_date,
    pr.role,
    d.name AS department,
    pr.position,
    pr.supervisor_id,
    CONCAT(sup.first_name,' ',sup.last_name) AS supervisor_name,
    pr.work_location_id,
    wl.name AS work_location,
    pr.work_location_detail,
    pr.salary,
    pr.total_experience_months, 
    pr.total_experience_text,
    pr.resume_url,

    bd.bank_name,
    bd.account_number,
    bd.ifsc_code,
    bd.branch_name,

    exp.exp_json   AS experience,
    docs.docs_json AS other_docs,
    exit_req.hr_final_lwd

  FROM employees e
  LEFT JOIN employee_personal     p  ON e.employee_id = p.employee_id
  LEFT JOIN employee_education    ed ON e.employee_id = ed.employee_id
  LEFT JOIN employee_professional pr ON e.employee_id = pr.employee_id
  LEFT JOIN sub_orgs              so ON pr.sub_org_id = so.id
  LEFT JOIN departments           d  ON pr.department_id = d.id
  LEFT JOIN employee_bank_details bd ON e.employee_id = bd.employee_id
  LEFT JOIN employees             sup ON pr.supervisor_id = sup.employee_id
  LEFT JOIN work_locations        wl  ON pr.work_location_id = wl.id

  LEFT JOIN (
  SELECT employee_id,
         JSON_ARRAYAGG(
           JSON_OBJECT(
             'company', company,
             'designation', designation,
             'start_date', DATE_FORMAT(start_date, '%Y-%m-%d'),
             'end_date', DATE_FORMAT(end_date, '%Y-%m-%d'),
             'doc_url',
               CASE
                 WHEN doc_url IS NULL THEN JSON_ARRAY()
                 WHEN JSON_VALID(doc_url) THEN CAST(doc_url AS JSON)
                 ELSE JSON_ARRAY(doc_url)
               END
           )
         ) AS exp_json
  FROM employee_experience
  GROUP BY employee_id
) exp ON e.employee_id = exp.employee_id

LEFT JOIN (
  SELECT employee_id,
         JSON_ARRAYAGG(other_doc_url) AS docs_json
  FROM employee_documents
  GROUP BY employee_id
) docs ON e.employee_id = docs.employee_id

LEFT JOIN (
  SELECT t1.employee_id, t1.hr_final_lwd
  FROM employee_exit_requests1 t1
  INNER JOIN (
    SELECT employee_id, MAX(id) AS latest_id
    FROM employee_exit_requests1
    
    GROUP BY employee_id
  ) t2 
  ON t1.employee_id COLLATE utf8mb4_0900_ai_ci 
   = t2.employee_id COLLATE utf8mb4_0900_ai_ci 
  AND t1.id = t2.latest_id
) exit_req ON e.employee_id COLLATE utf8mb4_0900_ai_ci 
   = exit_req.employee_id COLLATE utf8mb4_0900_ai_ci


  WHERE (
    e.first_name    LIKE ? OR
    e.last_name     LIKE ? OR
    e.email         LIKE ? OR
    e.employee_id   LIKE ? OR
    d.name          LIKE ?
  )
    AND e.org_id = ?
  ORDER BY e.employee_id;
`,

  UPDATE_EMPLOYEE_STATUS: `UPDATE employees SET status = 'Inactive' WHERE employee_id = ?`,

  UPDATE_EMPLOYEE_PASSWORD: `
    UPDATE employees 
    SET password = ? 
    WHERE email = ?;
  `,

  GET_EMPLOYEE_MAIL_IDENTITY: `
    SELECT email, mailbox_email, mail_enabled
    FROM employees
    WHERE employee_id = ?
    LIMIT 1
  `,

  GET_USER_ROLES: `
  SELECT id, name
    FROM user_roles
   ORDER BY id
`,

  GET_POSITIONS_BY_ROLE_AND_DEPT: `
  SELECT
    p.name
  FROM positions p
  WHERE
    (? = 'CEO'
       AND p.\`rank\` = 1)
    OR
    (? = 'Manager'      
       AND p.\`rank\` IN (2, 3))
    OR
    (? = 'Supervisor'     
       AND p.\`rank\` IN (4, 5))
    OR
    (? = 'Employee'  
       AND p.\`rank\` IN (6, 7, 8))
    OR
    (? = 'HR'  
       AND p.\`rank\` IN (3, 4, 5, 6, 7, 8))
    OR
    (? = 'Support'  
       AND p.\`rank\` IN (3, 4, 5, 6, 7, 8))
    OR
    (? = 'General'
       AND p.\`rank\` >= 9)
  GROUP BY
    p.name
  ORDER BY
    MIN(p.\`rank\`)
`,

  GET_POSITION_RANK: `
  SELECT \`rank\`
  FROM positions
  WHERE name = ?
  LIMIT 1
`,

  GET_MASTER_POSITIONS_BY_RANK_RANGE: `
  SELECT name
  FROM positions
  WHERE \`rank\` BETWEEN ? AND ?
    AND (department_id = ? OR department_id IS NULL)
  ORDER BY \`rank\` DESC
`,

  GET_SUPERVISORS_BY_POSITION_FILTERED: `
  SELECT
    e.employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS name,
    p.position,
    p.department_id,
    d.name AS department
  FROM employees e
  JOIN employee_professional p USING (employee_id)
  LEFT JOIN departments d ON p.department_id = d.id
  WHERE p.position IN (%POSITION_LIST%)
    AND e.status = 'Active'
    AND e.org_id = ?
  ORDER BY FIELD(p.position, %POSITION_LIST%)
`,

  GET_SUPERVISORS_BY_POSITION: `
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
   AND (pos.department_id = ? OR pos.department_id IS NULL)
   LEFT JOIN departments d ON p.department_id = d.id
  WHERE pos.\`rank\` BETWEEN ? AND ?
    AND e.status = 'Active' AND e.org_id = ?
  ORDER BY pos.\`rank\` DESC
`,

  UPDATE_SUPERVISOR_ASSIGNMENT_END: `
  UPDATE supervisor_assignments
     SET end_date = ?
   WHERE employee_id = ?
     AND end_date IS NULL
`,

  ADD_SUPERVISOR_ASSIGNMENT: `
  INSERT INTO supervisor_assignments
    (employee_id, supervisor_id, start_date)
  VALUES (?, ?, ?)
`,

  GET_SUPERVISOR_HISTORY: `
  SELECT
    sa.id,
    sa.supervisor_id,
    CONCAT(e.first_name, ' ', e.last_name) AS supervisor_name,
    DATE_FORMAT(sa.start_date, '%Y-%m-%d') AS start_date,
    CASE WHEN sa.end_date IS NULL THEN NULL ELSE DATE_FORMAT(sa.end_date, '%Y-%m-%d') END AS end_date
  FROM supervisor_assignments sa
  JOIN employees e ON e.employee_id = sa.supervisor_id
  WHERE sa.employee_id = ?
  ORDER BY sa.start_date DESC
`,
  SELECT_ORG: `SELECT no_employees FROM organizations WHERE id = ?`,
  COUNT_ACTIVE_EMPLOYEES_BY_ORG: `
    SELECT COUNT(*) AS cnt
    FROM employees e
    LEFT JOIN employee_professional p ON p.employee_id = e.employee_id
    WHERE e.org_id = ?
      AND SUBSTRING_INDEX(e.employee_id, '-', -1) NOT REGEXP '^S[0-9]{5}$'
      AND COALESCE(LOWER(TRIM(p.role)), '') NOT IN
        ('admin', 'hr', 'human resources', 'support')
  `,
  UPDATE_EMPLOYEE_IDS_BY_ORG: `
   UPDATE employees e
LEFT JOIN employee_personal ep
    ON ep.employee_id = e.employee_id
LEFT JOIN employee_education ee
    ON ee.employee_id = e.employee_id
LEFT JOIN employee_professional epr
    ON epr.employee_id = e.employee_id
LEFT JOIN employee_bank_details ebd
    ON ebd.employee_id = e.employee_id
LEFT JOIN employee_experience ex
    ON ex.employee_id = e.employee_id
LEFT JOIN employee_documents ed
    ON ed.employee_id = e.employee_id
LEFT JOIN employee_additional_certs eac
    ON eac.employee_id = e.employee_id

SET
    e.employee_id   = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    ep.employee_id  = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    ee.employee_id  = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    epr.employee_id = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    ebd.employee_id = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    ex.employee_id  = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    ed.employee_id  = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END),
    eac.employee_id = CONCAT(?, '-', CASE
      WHEN SUBSTRING_INDEX(e.employee_id, '-', -1) REGEXP '^S[0-9]{5}$'
      THEN SUBSTRING_INDEX(e.employee_id, '-', -1)
      ELSE LPAD(e.suffix, 6, '0')
    END)

WHERE e.org_id = ?;
  `,

  UPDATE_ACTIVE_SUPERVISOR_ASSIGNMENT_END: `
    UPDATE supervisor_assignments
    SET end_date = ?
    WHERE employee_id = ?
      AND end_date IS NULL
  `,

  INSERT_SUPERVISOR_ASSIGNMENT: `
    INSERT INTO supervisor_assignments
      (employee_id, supervisor_id, start_date)
    VALUES (?, ?, ?)
  `,

  GET_ACTIVE_SUPERVISOR_ASSIGNMENT: `
    SELECT *
    FROM supervisor_assignments
    WHERE employee_id = ?
      AND end_date IS NULL
    LIMIT 1
  `,

  GET_SUPERVISOR_ASSIGNMENT_RULE: `
  SELECT rank_mode, above_rank_count, department_scope
  FROM supervisor_assignment_settings
  WHERE org_id = ?
    AND (department_id = ? OR department_id IS NULL)
    AND is_active = 1
  ORDER BY department_id IS NULL ASC
  LIMIT 1
`,

  GET_EMPLOYEE_BY_CODE: `
SELECT
    e.employee_id,
    e.email,
    p.insurance_doc
FROM employees e
LEFT JOIN employee_personal p
    ON p.employee_id = e.employee_id
WHERE e.employee_id = ?
`,

  UPDATE_EMPLOYEE_INSURANCE_DOC: `
UPDATE employee_personal
SET insurance_doc = ?
WHERE employee_id = ?
`,

  GET_EMPLOYEE_BY_PAN: `
SELECT
    e.employee_id,
    e.email,
    p.pan_number,
    p.form16_part_a_doc,
    p.form16_part_b_doc
FROM employees e
LEFT JOIN employee_personal p
ON p.employee_id = e.employee_id
WHERE UPPER(p.pan_number)=UPPER(?)
`,

  UPDATE_EMPLOYEE_FORM16_PART_A_DOC: `
UPDATE employee_personal
SET form16_part_a_doc = ?
WHERE employee_id = ?
`,

  UPDATE_EMPLOYEE_FORM16_PART_B_DOC: `
UPDATE employee_personal
SET form16_part_b_doc = ?
WHERE employee_id = ?
`,

  GET_WORK_LOCATIONS: `
  SELECT
    id,
    name,
    requires_where
  FROM work_locations
  WHERE org_id = ?
    AND status = 'Active'
  ORDER BY name ASC
`,

  GET_WORK_LOCATION_BY_ID: `
  SELECT
    id,
    name,
    requires_where
  FROM work_locations
  WHERE id = ?
    AND org_id = ?
    AND status = 'Active'
  LIMIT 1
`,
};
