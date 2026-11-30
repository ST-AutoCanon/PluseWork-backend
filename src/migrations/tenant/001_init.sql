 CREATE TABLE IF NOT EXISTS employees (
  employee_id VARCHAR(20) PRIMARY KEY,
  first_name VARCHAR(50),
  middle_name VARCHAR(50),
  last_name VARCHAR(50),
  email VARCHAR(100),
  password VARCHAR(255),
  phone_number VARCHAR(15),
  dob DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  org_id INT UNSIGNED,
  status ENUM('Active','Inactive') DEFAULT 'Active',
  suffix INT
);

CREATE TABLE IF NOT EXISTS guest_houses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  org_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_guest_house_org_name (org_id, name),
  INDEX idx_guest_house_org_active (org_id, is_active)
);

CREATE TABLE IF NOT EXISTS employee_personal (
  employee_id VARCHAR(20) PRIMARY KEY,
  address TEXT,
  father_name VARCHAR(50),
  mother_name VARCHAR(50),
  gender ENUM('Male','Female','Other'),
  marital_status ENUM('Married','Unmarried'),
  spouse_name VARCHAR(50),
  marriage_date DATE,
  aadhaar_number VARCHAR(16),
  aadhaar_doc_url VARCHAR(255),
  pan_number VARCHAR(10),
  pan_doc_url VARCHAR(255),
  passport_number VARCHAR(20),
  voter_id VARCHAR(20),
  photo_url VARCHAR(255),
  insurance_doc VARCHAR(500),
  form16_doc VARCHAR(500),
  alternate_email VARCHAR(255),
  alternate_number VARCHAR(20),
  blood_group VARCHAR(5),
  emergency_contact_person VARCHAR(50),
  emergency_name VARCHAR(255),
  emergency_number VARCHAR(20),
  father_dob DATE,
  father_gov_doc_url VARCHAR(512),
  mother_dob DATE,
  mother_gov_doc_url VARCHAR(512),
  spouse_dob DATE,
  spouse_gov_doc_url VARCHAR(512),
  child1_name VARCHAR(255),
  child1_dob DATE,
  child1_gov_doc_url VARCHAR(512),
  child2_name VARCHAR(255),
  child2_dob DATE,
  child2_gov_doc_url VARCHAR(512),
  child3_name VARCHAR(255),
  child3_dob DATE,
  child3_gov_doc_url VARCHAR(512),
  passport_doc_url VARCHAR(512),
  voter_id_doc_url VARCHAR(512),
  driving_license_number VARCHAR(255),
  driving_license_doc_url VARCHAR(512),
  uan_number VARCHAR(30),
  pf_number VARCHAR(30),
  esi_number VARCHAR(30)
);

CREATE TABLE IF NOT EXISTS employee_professional (
  employee_id VARCHAR(20) PRIMARY KEY,
  sub_org_id INT,
  employee_type VARCHAR(50),
  role VARCHAR(50),
  department_id INT,
  position VARCHAR(100),
  supervisor_id VARCHAR(20),
  salary DECIMAL(10,2),
  total_experience_months INT DEFAULT 0,
  total_experience_text VARCHAR(50) NULL,
  resume_url VARCHAR(500),
  joining_date DATE,
  work_location_id INT NULL,
  work_location_detail VARCHAR(255) NULL
);

CREATE TABLE IF NOT EXISTS employee_education (
  employee_id VARCHAR(20) PRIMARY KEY,
  tenth_institution VARCHAR(255),
  tenth_year YEAR,
  tenth_board VARCHAR(100),
  tenth_score DECIMAL(5,2),
  tenth_cert_url TEXT,
  twelfth_institution VARCHAR(255),
  twelfth_year YEAR,
  twelfth_board VARCHAR(100),
  twelfth_score DECIMAL(5,2),
  twelfth_cert_url TEXT,
  ug_institution VARCHAR(255),
  ug_year YEAR,
  ug_board VARCHAR(100),
  ug_score DECIMAL(5,2),
  ug_cert_url TEXT,
  pg_institution VARCHAR(255),
  pg_year YEAR,
  pg_board VARCHAR(100),
  pg_score DECIMAL(5,2),
  pg_cert_url TEXT
);

CREATE TABLE IF NOT EXISTS employee_documents (
  document_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(20),
  other_doc_url VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS employee_bank_details (
  bank_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(20),
  employee_name VARCHAR(100),
  bank_name VARCHAR(100),
  account_number VARCHAR(20),
  ifsc_code VARCHAR(20),
  branch_name VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS employee_additional_certs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(20),
  cert_name VARCHAR(255),
  institution VARCHAR(255),
  year VARCHAR(10),
  file_urls TEXT,
  created_at DATETIME,
  updated_at DATETIME
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100),
  token VARCHAR(255),
  expiry_time DATETIME,
  org_id VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS sidebar_menu_access (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sidebar_item_id INT,
  role VARCHAR(50),
  org_id INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS positions (
  id int NOT NULL AUTO_INCREMENT,
  name varchar(255) DEFAULT NULL,
  department_id int DEFAULT NULL,
  `rank` tinyint DEFAULT NULL,
  PRIMARY KEY (id)
);


CREATE TABLE IF NOT EXISTS add_project (
  id INT AUTO_INCREMENT PRIMARY KEY,
  org_id INT UNSIGNED,
  company_name VARCHAR(255),
  project_name VARCHAR(255),
  project_poc_name VARCHAR(255),
  project_poc_contact VARCHAR(50),
  payment_type VARCHAR(50),
  company_gst VARCHAR(50),
  company_pan VARCHAR(50),
  company_address TEXT,
  country VARCHAR(50),
  state VARCHAR(50),
  project_category JSON,
  start_date DATE,
  end_date DATE,
  service_mode VARCHAR(50),
  service_location VARCHAR(255),
  project_status VARCHAR(50),
  description TEXT,
  attachment_url TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sts_owners (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT,
  sts_owner VARCHAR(255),
  sts_contact VARCHAR(50),
  employee_list TEXT,
  key_considerations TEXT,
  sts_owner_id VARCHAR(10)
);

CREATE TABLE IF NOT EXISTS milestones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT,
  milestone_details TEXT,
  start_date DATE,
  end_date DATE,
  current_status VARCHAR(255),
  dependency VARCHAR(255),
  assigned_to VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS financial_details (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT,
  milestone_id INT,
  project_amount DECIMAL(12,2),
  tds_percentage DECIMAL(5,2),
  tds_amount DECIMAL(12,2),
  gst_percentage DECIMAL(5,2),
  gst_amount DECIMAL(12,2),
  total_amount DECIMAL(12,2),
  m_actual_percentage DECIMAL(5,2),
  m_actual_amount DECIMAL(12,2),
  m_tds_percentage DECIMAL(5,2),
  m_tds_amount DECIMAL(12,2),
  m_gst_percentage DECIMAL(5,2),
  m_gst_amount DECIMAL(12,2),
  m_total_amount DECIMAL(12,2),
  status ENUM('Pending','Received'),
  completed_date DATE,
  monthly_fixed_amount DECIMAL(12,2),
  service_description TEXT,
  month_year VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255),
  icon VARCHAR(255),
  org_id VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS assets (
  asset_id VARCHAR(50) PRIMARY KEY,
  org_id INT UNSIGNED,
  asset_name VARCHAR(100),
  configuration TEXT,
  valuation_date DATE,
  assigned_to TEXT,
  document_path VARCHAR(255),
  created_at DATE,
  category VARCHAR(50),
  sub_category VARCHAR(255),
  status ENUM('In Use','Not Using','Decommissioned','Returned'),
  count INT,
  asset_code VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS chat_rooms (
  room_id INT AUTO_INCREMENT PRIMARY KEY,
  room_name VARCHAR(100),
  created_by VARCHAR(20),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_group TINYINT(1)
);



CREATE TABLE `punch_policies` (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  org_id bigint unsigned NOT NULL,
  policy_name varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  description varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  policy_type enum('late_login','miss_punch_out','less_login_hours') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'late_login',
  applies_to enum('all','specific') CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'specific',
  deduction_basis enum('percentage','amount') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'percentage',
  deduction_type enum('half_day','full_day') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'half_day',
  deduction_value decimal(10,2) NOT NULL DEFAULT '0.00',
  half_day_deduction_basis enum('percentage','amount') COLLATE utf8mb4_general_ci DEFAULT NULL,
  half_day_deduction_value decimal(10,2) DEFAULT NULL,
  full_day_deduction_basis enum('percentage','amount') COLLATE utf8mb4_general_ci DEFAULT NULL,
  full_day_deduction_value decimal(10,2) DEFAULT NULL,
  min_duration int DEFAULT '15',
  limit_weekly int NOT NULL DEFAULT '2',
  limit_monthly int NOT NULL DEFAULT '4',
  half_day_below_hours decimal(5,2) NOT NULL DEFAULT '3.00',
  full_day_below_hours decimal(5,2) NOT NULL DEFAULT '1.00',
  enable_full_day_threshold tinyint(1) NOT NULL DEFAULT '1',
  late_count_limit int NOT NULL DEFAULT '22',
  late_within_days int NOT NULL DEFAULT '15',
  shift_mode varchar(20) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'general',
  punch_in_time time DEFAULT NULL,
buffer_time int NOT NULL DEFAULT '15',
  punch_out_time time DEFAULT NULL,
  shift json DEFAULT NULL,
  skip_if_regularised tinyint(1) NOT NULL DEFAULT '1',
  policy_status enum('active','inactive') CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'active',
effective_from date NOT NULL,
  effective_till date DEFAULT NULL,
  created_b varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  updated_b varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at timestamp NULL DEFAULT NULL
 ) ;


CREATE TABLE `punch_policy_assignments` (
  id bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  policy_id bigint unsigned NOT NULL,
  org_id bigint unsigned NOT NULL,
  assignment_type enum('group','department','employee') CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'group',
  reference_id varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  reference_name varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
  
) ;

CREATE TABLE IF NOT EXISTS download_details (
  id INT AUTO_INCREMENT PRIMARY KEY,
  org_id INT UNSIGNED,
  invoice_type VARCHAR(100),
  invoice_number VARCHAR(50),
  to_name VARCHAR(255),
  address TEXT,
  contact VARCHAR(100),
  company_gst VARCHAR(50),
  country VARCHAR(100),
  state VARCHAR(100),
  invoice_date DATE,
  reference_date DATE,
  reference_id VARCHAR(100),
  place_of_supply VARCHAR(100),
  with_seal TINYINT(1),
  line_items JSON,
  sub_total DECIMAL(10,2),
  gst DECIMAL(5,2),
  gst_amount DECIMAL(10,2),
  advance DECIMAL(10,2),
  total_excluding_tax DECIMAL(10,2),
  total_including_tax DECIMAL(10,2),
  terms TEXT,
  round_off TINYINT(1) NOT NULL DEFAULT 0,
  round_off_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_cancelled TINYINT(1) NOT NULL DEFAULT 0,
  cancelled_at DATETIME NULL,
  currency VARCHAR(10),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoice_numbers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  org_id INT UNSIGNED,
  invoice_type VARCHAR(50),
  financial_year VARCHAR(50),
  sequence INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  projectId INT,
  invoiceType VARCHAR(50),
  invoiceDate DATE,
  invoiceNo VARCHAR(50),
  referenceId VARCHAR(50),
  referenceDate DATE,
  workDescription TEXT,
  subTotal DECIMAL(10,2),
  advance DECIMAL(10,2),
  totalExcludingTax DECIMAL(10,2),
  totalIncludingTax DECIMAL(10,2),
  terms TEXT,
  lineItems TEXT,
  gst DECIMAL(10,2),
  gstAmount DECIMAL(10,2),
  totalAmount DECIMAL(10,2),
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP,
  gstPayment VARCHAR(50),
  milestoneId INT,
  status VARCHAR(20),
  round_off TINYINT(1) NOT NULL DEFAULT 0,
  round_off_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  currency VARCHAR(10),
  isCancelled TINYINT(1) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS emp_attendence (
  punch_id int NOT NULL AUTO_INCREMENT PRIMARY KEY,
  employee_id varchar(20),
  punch_status enum('Punch In','Punch Out') NOT NULL,
  punchin_time datetime DEFAULT NULL,
  punchin_device varchar(255) DEFAULT NULL,
  punchin_location varchar(255) DEFAULT NULL,
  punchout_time datetime DEFAULT NULL,
  punchout_device varchar(255) DEFAULT NULL,
  punchout_location varchar(255) DEFAULT NULL,
  punchmode enum('Manual','Automatic') NOT NULL DEFAULT 'Manual',
   late_login tinyint(1) NOT NULL DEFAULT '0',
  KEY employee_id (employee_id),
  CONSTRAINT emp_attendence_ibfk_1 FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS leave_regularisation_requests (
  id int NOT NULL AUTO_INCREMENT,
  org_id int NOT NULL,
  employee_id varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  regularisation_type enum('missed_punch_out','missed_punch_in','late_login','missed_apply_leave','deficit_in_punch_hours') COLLATE utf8mb4_general_ci NOT NULL,
  selected_dates json NOT NULL,
  primary_date date NOT NULL,
  comment text COLLATE utf8mb4_general_ci NOT NULL,
  status enum('Pending','Approved','Rejected') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'Pending',
  approver_comments text COLLATE utf8mb4_general_ci,
  approver_name varchar(150) COLLATE utf8mb4_general_ci DEFAULT NULL,
  approver_employee_id varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ;


CREATE TABLE IF NOT EXISTS leavequeries (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  org_id int unsigned DEFAULT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  reason text,
  status enum('Approved','Rejected','pending') NOT NULL DEFAULT 'pending',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  leave_type varchar(50) DEFAULT NULL,
  comments text,
  H_F_day varchar(30) DEFAULT NULL,
  compensated_days decimal(5,2) DEFAULT '0.00',
  deducted_days decimal(5,2) DEFAULT '0.00',
  loss_of_pay_days decimal(5,2) DEFAULT '0.00',
  preserved_leave_days decimal(5,2) DEFAULT '0.00',
  is_defaulted tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (id),
  KEY idx_leavequeries_employee (employee_id),
  KEY idx_leavequeries_status (status),
  KEY idx_leavequeries_start_date (start_date),
  KEY idx_leavequeries_end_date (end_date)
);
CREATE TABLE IF NOT EXISTS employee_leave_balances (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  leave_type varchar(64) NOT NULL,
  remaining int NOT NULL DEFAULT '0',
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_emp_leave_type` (`employee_id`,`leave_type`),
  CONSTRAINT `employee_leave_balances_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`employee_id`) ON DELETE CASCADE
) ;

CREATE TABLE IF NOT EXISTS employee_leave_carry_forward (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  employee_id varchar(64) NOT NULL,
  year int NOT NULL,
  leave_type varchar(64) NOT NULL,
  amount decimal(8,2) NOT NULL DEFAULT '0.00',
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY ux_emp_year_type (employee_id,year,leave_type),
  KEY employee_id (employee_id),
  KEY year (year)
) ;


CREATE TABLE IF NOT EXISTS reimbursement (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(10) NOT NULL,
  department_id int DEFAULT NULL,
  project varchar(255) DEFAULT NULL,
  claim_type varchar(100) NOT NULL,
  transport_type enum('Outstation','Intercity','Fuel') DEFAULT NULL,
  participants json DEFAULT NULL,
  comments text,
  status enum('pending','approved','rejected') DEFAULT 'pending',
  payment_status varchar(15) NOT NULL DEFAULT 'Pending',
  paid_date date DEFAULT NULL,
  approved_date date DEFAULT NULL,
  approver_id varchar(10) DEFAULT NULL,
  aggregated_total decimal(12,2) DEFAULT NULL,
  approver_name varchar(50) DEFAULT NULL,
  approver_designation varchar(50) DEFAULT NULL,
  approver_comments text,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY department_id (department_id),
  KEY fk_reimbursement_employee (employee_id),
  CONSTRAINT fk_reimbursement_employee FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT reimbursement_ibfk_2 FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS reimbursement_lines (
  id bigint NOT NULL AUTO_INCREMENT,
  reimbursement_id int NOT NULL,
  line_index int NOT NULL DEFAULT '0',
  purpose text,
  date date DEFAULT NULL,
  from_date date DEFAULT NULL,
  to_date date DEFAULT NULL,
  travel_from varchar(255) DEFAULT NULL,
  travel_to varchar(255) DEFAULT NULL,
  transport_amount decimal(12,2) DEFAULT '0.00',
  accommodation_fees decimal(12,2) DEFAULT '0.00',
  da decimal(12,2) DEFAULT '0.00',
  total_amount decimal(12,2) DEFAULT '0.00',
  meal_type varchar(60) DEFAULT NULL,
  meals_objective varchar(255) DEFAULT NULL,
  purchasing_item varchar(255) DEFAULT NULL,
  stationairy_item varchar(255) DEFAULT NULL,
  service_provider varchar(255) DEFAULT NULL,
  meta json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `reimbursement_id` (`reimbursement_id`,`line_index`),
  CONSTRAINT `fk_rl_reimbursement` FOREIGN KEY (`reimbursement_id`) REFERENCES `reimbursement` (`id`) ON DELETE CASCADE
) ;

CREATE TABLE IF NOT EXISTS reimbursement_attachments (
  id bigint NOT NULL AUTO_INCREMENT,
  reimbursement_id int NOT NULL,
  line_id bigint DEFAULT NULL,
  file_name varchar(512) NOT NULL,
  file_size bigint DEFAULT '0',
  mime_type varchar(128) DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY reimbursement_id (reimbursement_id),
  KEY line_id (line_id),
  CONSTRAINT fk_attach_line FOREIGN KEY (line_id) REFERENCES reimbursement_lines (id) ON DELETE CASCADE,
  CONSTRAINT fk_attach_reim FOREIGN KEY (reimbursement_id) REFERENCES reimbursement (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  user_id varchar(20) NOT NULL,
  meeting_id int DEFAULT NULL,
  policy_id bigint DEFAULT NULL,
  message text NOT NULL,
  triggered_at timestamp NULL DEFAULT NULL,
  is_read tinyint(1) NOT NULL DEFAULT '0',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_id (user_id),
  KEY idx_meeting_id (meeting_id),
  KEY idx_policy_id (policy_id),
  KEY idx_triggered_at (triggered_at),
  KEY idx_is_read (is_read)
);


CREATE TABLE IF NOT EXISTS employee_experience (
  experience_id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  company varchar(255) DEFAULT NULL,
  designation varchar(255) DEFAULT NULL,
  start_date date DEFAULT NULL,
  end_date date DEFAULT NULL,
  doc_url text,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (experience_id),
  KEY fk_employee_experience_employee_id (employee_id),
  CONSTRAINT fk_employee_experience_employee_id FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS threads (
  id int NOT NULL AUTO_INCREMENT,
  org_id int unsigned DEFAULT NULL,
  sender_id varchar(10) NOT NULL,
  recipient_id varchar(10) NOT NULL,
  department_id int DEFAULT NULL,
  status enum('open','pending_close','closed') DEFAULT 'open',
  feedback enum('Very Unsatisfied','Unsatisfied','Satisfied','Very Satisfied') DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  subject varchar(255) DEFAULT NULL,
  latest_message text,
  note text,
  close_requested_by VARCHAR(20) NULL,
  close_requested_at DATETIME NULL,
  closed_by VARCHAR(20) NULL,
  closed_at DATETIME NULL,
  auto_closed TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY fk_threads_employee (sender_id),
   CONSTRAINT fk_threads_employee FOREIGN KEY (sender_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
 );

 CREATE TABLE IF NOT EXISTS employee_queries (
  id int NOT NULL AUTO_INCREMENT,
  thread_id int NOT NULL,
  sender_id varchar(10) NOT NULL,
  sender_role varchar(50) NOT NULL,
  message text NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  attachment_url varchar(255) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY thread_id (thread_id),
  CONSTRAINT employee_queries_ibfk_1 FOREIGN KEY (thread_id) REFERENCES threads (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS message_read_status (
  id int NOT NULL AUTO_INCREMENT,
  message_id int NOT NULL,
  recipient_id varchar(10) NOT NULL,
  is_read tinyint(1) DEFAULT '0',
  read_at timestamp NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY message_id (message_id),
  CONSTRAINT message_read_status_ibfk_1 FOREIGN KEY (message_id) REFERENCES employee_queries (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS room_members (
  room_id int NOT NULL,
  employee_id varchar(20) NOT NULL,
  joined_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id,employee_id),
  KEY idx_room_members_emp (employee_id),
  CONSTRAINT fk_rm_employee FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rm_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  message_id bigint NOT NULL AUTO_INCREMENT,
  room_id int NOT NULL,
  sender_id varchar(20) DEFAULT NULL,
  message_text text NOT NULL,
  type enum('text','file') NOT NULL DEFAULT 'text',
  file_url varchar(255) DEFAULT NULL COMMENT 'If type="file", URL or path here',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  latitude decimal(9,6) DEFAULT NULL,
  longitude decimal(9,6) DEFAULT NULL,
  address text,
  PRIMARY KEY (message_id),
  KEY idx_messages_room (room_id),
  KEY idx_messages_sender (sender_id),
  CONSTRAINT fk_msg_room FOREIGN KEY (room_id) REFERENCES chat_rooms (room_id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS message_reads (
  message_id bigint NOT NULL,
  reader_id varchar(20) NOT NULL,
  read_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id,reader_id),
  KEY reader_id (reader_id),
  CONSTRAINT message_reads_ibfk_1 FOREIGN KEY (message_id) REFERENCES messages (message_id) ON DELETE CASCADE,
  CONSTRAINT message_reads_ibfk_2 FOREIGN KEY (reader_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS templates (
  id bigint NOT NULL AUTO_INCREMENT,
  organization_id int unsigned NOT NULL,
  name varchar(255) NOT NULL,
  template_type varchar(64) DEFAULT 'generic',
  grapes_json longtext,
  html longtext,
  css longtext,
  layout longtext,
  thumbnail_url varchar(1024) DEFAULT NULL,
  meta longtext,
  version int DEFAULT '1',
  created_by int DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_default tinyint(1) DEFAULT '0',
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS template_versions (
  id bigint NOT NULL AUTO_INCREMENT,
  template_id bigint NOT NULL,
  grapes_json longtext,
  html longtext,
  css longtext,
  version_num int DEFAULT NULL,
  created_by int DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY template_id (template_id),
  CONSTRAINT template_versions_ibfk_1 FOREIGN KEY (template_id) REFERENCES templates (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS holidays (
  id int NOT NULL AUTO_INCREMENT,
  org_id int unsigned DEFAULT NULL,
  date date NOT NULL,
  occasion varchar(255) NOT NULL,
  type enum('Optional','Company') DEFAULT NULL,
  PRIMARY KEY (id)
  );

CREATE TABLE IF NOT EXISTS supervisor_assignments (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  supervisor_id varchar(20) NOT NULL,
  start_date date NOT NULL,
  end_date date DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY supervisor_assignments_ibfk_1 (employee_id),
  KEY supervisor_assignments_ibfk_2 (supervisor_id),
  CONSTRAINT supervisor_assignments_ibfk_1 FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT supervisor_assignments_ibfk_2 FOREIGN KEY (supervisor_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS leave_policy (
  id int unsigned NOT NULL AUTO_INCREMENT,
  org_id int unsigned DEFAULT NULL,
  period enum('yearly','half','quarter') NOT NULL DEFAULT 'yearly',
  year_start date NOT NULL,
  year_end date NOT NULL,
  leave_settings json DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  emp_lop int NOT NULL DEFAULT '0',
  leave_type varchar(255) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_leave_policy_period (period),
  KEY idx_leave_policy_year_start (year_start),
  KEY idx_leave_policy_year_end (year_end),
  CONSTRAINT leave_policy_chk_1 CHECK ((year_start <= year_end))
);

CREATE TABLE IF NOT EXISTS assigned_compensations (
  id int NOT NULL AUTO_INCREMENT,
  org_id int NOT NULL,
  compensation_plan_name varchar(100) NOT NULL,
  assigned_data json NOT NULL,
  assigned_by varchar(100) DEFAULT NULL,
  assigned_date datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS compensation_plans (
  id int NOT NULL AUTO_INCREMENT,
  org_id int DEFAULT NULL,
  compensation_plan_name varchar(255) DEFAULT NULL,
  plan_data json DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS compensation_working_days (
  id bigint NOT NULL AUTO_INCREMENT,
  compensation_plan_id int NOT NULL,
  sunday enum('fullDay','halfDay','weekOff') DEFAULT 'weekOff',
  monday enum('fullDay','halfDay','weekOff') DEFAULT 'fullDay',
  tuesday enum('fullDay','halfDay','weekOff') DEFAULT 'fullDay',
  wednesday enum('fullDay','halfDay','weekOff') DEFAULT 'fullDay',
  thursday enum('fullDay','halfDay','weekOff') DEFAULT 'fullDay',
  friday enum('fullDay','halfDay','weekOff') DEFAULT 'fullDay',
  saturday enum('fullDay','halfDay','weekOff') DEFAULT 'weekOff',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY compensation_plan_id (compensation_plan_id),
  CONSTRAINT compensation_working_days_ibfk_1 FOREIGN KEY (compensation_plan_id) REFERENCES compensation_plans (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS config (
  `key` varchar(50) NOT NULL,
  org_id varchar(20) NOT NULL,
  `value` varchar(255) NOT NULL,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key`,org_id),
  KEY idx_config_org_key (org_id,`key`)
);

CREATE TABLE IF NOT EXISTS employee_advance_details (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  advance_amount decimal(10,2) NOT NULL,
  recovery_months int NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  applicable_months varchar(21) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (id),
  KEY employee_id (employee_id),
  CONSTRAINT employee_advance_details_ibfk_1 FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_bonus_details (
  id int NOT NULL AUTO_INCREMENT,
  org_id int NOT NULL,
  percentage_ctc decimal(5,2) DEFAULT NULL,
  percentage_monthly_salary decimal(5,2) DEFAULT NULL,
  fixed_amount decimal(10,2) DEFAULT NULL,
  applicable_month varchar(7) NOT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_employee_bonus_org_id (org_id)
);

CREATE TABLE `employee_lop_records` (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(64) COLLATE utf8mb4_general_ci NOT NULL,
  leave_id bigint DEFAULT NULL,
  lop_days int NOT NULL DEFAULT '0',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ;

CREATE TABLE lop_records (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  employee_id varchar(64) NOT NULL,
  leave_id bigint unsigned NOT NULL,
  lop_days decimal(8,2) NOT NULL DEFAULT '0.00',
  reason text,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `employee_id` (`employee_id`),
  KEY `leave_id` (`leave_id`)
) ;

CREATE TABLE leave_audit (
  id int NOT NULL AUTO_INCREMENT,
  leave_id int NOT NULL,
  actor_id varchar(20) DEFAULT NULL,
  action varchar(100) NOT NULL,
  detail json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_leave` (`leave_id`)
);


CREATE TABLE leave_attachments (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  leave_id bigint NOT NULL,
  file_name varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  file_path varchar(1024) COLLATE utf8mb4_general_ci DEFAULT NULL,
  mime_type varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  size bigint DEFAULT '0',
  org_id varchar(64) COLLATE utf8mb4_general_ci NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `leave_id` (`leave_id`),
  KEY `org_id` (`org_id`)
) ;

CREATE TABLE IF NOT EXISTS employee_monthly_lop (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  month tinyint unsigned NOT NULL,
  year smallint unsigned NOT NULL,
  lop int NOT NULL DEFAULT '0',
  computed_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_emp_month_year (employee_id,month,year),
  KEY idx_emp_month (employee_id,year,month)
);

CREATE TABLE IF NOT EXISTS face_data (
  id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(20) NOT NULL,
  label varchar(100) DEFAULT NULL,
  descriptors json DEFAULT NULL,
  PRIMARY KEY (id),
  KEY employee_id (employee_id)
);

CREATE TABLE IF NOT EXISTS letterhead (
  id int unsigned NOT NULL AUTO_INCREMENT,
  letterhead_code varchar(10) NOT NULL,
  template_name varchar(255) DEFAULT NULL,
  letter_type varchar(100) NOT NULL,
  subject varchar(255) DEFAULT NULL,
  body text,
  recipient_name varchar(255) DEFAULT NULL,
  address text,
  date date DEFAULT NULL,
  signature varchar(255) DEFAULT NULL,
  employee_name varchar(255) DEFAULT NULL,
  position varchar(255) DEFAULT NULL,
  effective_date date DEFAULT NULL,
  attachment varchar(255) DEFAULT NULL,
  title varchar(10) DEFAULT NULL,
  mobile_number varchar(20) DEFAULT NULL,
  email varchar(255) DEFAULT NULL,
  annual_salary varchar(50) DEFAULT NULL,
  date_of_appointment date DEFAULT NULL,
  place varchar(100) DEFAULT NULL,
  company_name varchar(255) DEFAULT NULL,
  company_address text,
  company_address_line2 varchar(255) DEFAULT NULL,
  gstin_number varchar(50) DEFAULT NULL,
  cin_number varchar(50) DEFAULT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  org_id bigint unsigned NOT NULL DEFAULT '1',

  -- ========== MISSING COLUMNS (add these) ==========
  designation varchar(255) DEFAULT NULL,
  authorized_signatory_name varchar(255) DEFAULT NULL,
  basic_monthly varchar(50) DEFAULT NULL,
  basic_yearly varchar(50) DEFAULT NULL,
  hra_monthly varchar(50) DEFAULT NULL,
  hra_yearly varchar(50) DEFAULT NULL,
  bonus_monthly varchar(50) DEFAULT NULL,
  bonus_yearly varchar(50) DEFAULT NULL,
  gross_monthly varchar(50) DEFAULT NULL,
  gross_yearly varchar(50) DEFAULT NULL,
  net_monthly varchar(50) DEFAULT NULL,
  net_yearly varchar(50) DEFAULT NULL,
  other_monthly varchar(50) DEFAULT NULL,
  other_yearly varchar(50) DEFAULT NULL,
  bank_name varchar(255) DEFAULT NULL,
  branch_name varchar(255) DEFAULT NULL,
  date_of_birth date DEFAULT NULL,
  residential_address text,
  relieving_date date DEFAULT NULL,
  resignation_date date DEFAULT NULL,
  employee_id varchar(20) DEFAULT NULL,
  details_message_body text,
  subject_purpose varchar(255) DEFAULT NULL,
  -- ================================================

  PRIMARY KEY (id),
  UNIQUE KEY ux_letterhead_code (letterhead_code),
  KEY idx_letter_type (letter_type),
  KEY idx_employee_name (employee_name),
  KEY idx_org_id (org_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS letterhead_templates (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  letter_type varchar(100) NOT NULL,
  content text NOT NULL,
  subject varchar(255) DEFAULT NULL,
  company_name varchar(255) DEFAULT NULL,
  company_address text,
  company_address_line2 text,
  gstin_number varchar(20) DEFAULT NULL,
  cin_number varchar(30) DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  org_id bigint unsigned NOT NULL DEFAULT '1',
  PRIMARY KEY (id),
  UNIQUE KEY ux_org_letter_type (org_id,letter_type),
  KEY idx_letter_type (letter_type),
  KEY idx_org_id (org_id)
);

CREATE TABLE IF NOT EXISTS old_employee_details (
  id int NOT NULL AUTO_INCREMENT,
  org_id int unsigned DEFAULT NULL,
  employee_name varchar(100) DEFAULT NULL,
  employee_id varchar(20) DEFAULT NULL,
  gender varchar(10) DEFAULT NULL,
  designation varchar(100) DEFAULT NULL,
  date_of_joining date DEFAULT NULL,
  account_no varchar(30) DEFAULT NULL,
  working_days int DEFAULT NULL,
  leaves_taken int DEFAULT NULL,
  uin_no varchar(30) DEFAULT NULL,
  pan_number varchar(20) DEFAULT NULL,
  esi_number varchar(30) DEFAULT NULL,
  pf_number varchar(30) DEFAULT NULL,
  basic decimal(10,2) DEFAULT NULL,
  hra decimal(10,2) DEFAULT NULL,
  other_allowance decimal(10,2) DEFAULT NULL,
  pf decimal(10,2) DEFAULT NULL,
  esi decimal(15,2) DEFAULT '0.00',          -- ← missing
  insurance decimal(15,2) DEFAULT '0.00',    -- ← missing
  esi_insurance decimal(10,2) DEFAULT NULL,
  professional_tax decimal(10,2) DEFAULT NULL,
  tds decimal(10,2) DEFAULT NULL,
  gross_earnings decimal(10,2) DEFAULT NULL,
  total_deductions decimal(10,2) DEFAULT NULL,
  net_salary decimal(10,2) DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  month int DEFAULT NULL,
  year int DEFAULT NULL,
  PRIMARY KEY (id),
  CONSTRAINT old_employee_details_chk_1 CHECK ((month between 1 and 12)),
  CONSTRAINT old_employee_details_chk_2 CHECK ((year >= 1900))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS overtime_details (
  punch_id varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  work_date date NOT NULL,
  employee_id varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  extra_hours decimal(5,2) NOT NULL,
  rate decimal(10,2) DEFAULT NULL,
  project varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  supervisor varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  comments text COLLATE utf8mb4_general_ci,
  status enum('Pending','Approved','Rejected') COLLATE utf8mb4_general_ci DEFAULT 'Pending',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  org_id int unsigned DEFAULT NULL,
  PRIMARY KEY (punch_id,work_date),
  UNIQUE KEY unique_punch_per_day (employee_id,work_date,punch_id),
  UNIQUE KEY unique_punch (punch_id),
  KEY idx_org_id (org_id),
  CONSTRAINT `overtime_details_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`employee_id`)
);

CREATE TABLE IF NOT EXISTS salary_calculation_period (
  id int NOT NULL DEFAULT '1',
  org_id int NOT NULL,
  cutoff_date int NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_org (org_id),
  CONSTRAINT salary_calculation_period_chk_1 CHECK (((cutoff_date >= 1) and (cutoff_date <= 31)))
);

CREATE TABLE IF NOT EXISTS salary_preferences (
  org_id int NOT NULL,
  selected_month varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  selected_year varchar(4) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  selected_template_id bigint DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (org_id),
  KEY fk_salary_preferences_template (selected_template_id),
  CONSTRAINT fk_salary_preferences_template FOREIGN KEY (selected_template_id) REFERENCES templates (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS saturday_holidays (
  id int NOT NULL AUTO_INCREMENT,
  month_year varchar(7) NOT NULL,
  saturdays varchar(10) DEFAULT NULL,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS tasks (
  task_id int NOT NULL AUTO_INCREMENT,
  employee_id varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  task_title varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  description text COLLATE utf8mb4_general_ci,
  start_date date DEFAULT NULL,
  due_date date DEFAULT NULL,
  status varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  percentage int DEFAULT '0',
  progress_percentage int DEFAULT '0',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id),
  KEY fk_employee (employee_id),
  CONSTRAINT fk_employee FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS task_messages (
  message_id int NOT NULL AUTO_INCREMENT,
  task_id int NOT NULL,
  employee_id varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  message_data json NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (message_id),
  UNIQUE KEY uq_task (task_id),
  KEY idx_employee (employee_id),
  CONSTRAINT fk_task_messages_employee FOREIGN KEY (employee_id) REFERENCES employees (employee_id) ON DELETE SET NULL,
  CONSTRAINT fk_task_messages_task FOREIGN KEY (task_id) REFERENCES tasks (task_id) ON DELETE CASCADE
);



CREATE TABLE IF NOT EXISTS vendors (
  vendor_id int NOT NULL AUTO_INCREMENT,
  company_name varchar(255) NOT NULL,
  registered_address varchar(255) DEFAULT NULL,
  city varchar(100) DEFAULT NULL,
  state varchar(100) DEFAULT NULL,
  pin_code varchar(10) DEFAULT NULL,
  gst_number varchar(20) DEFAULT NULL,
  pan_number varchar(20) DEFAULT NULL,
  company_type varchar(100) DEFAULT NULL,
  contact1_name varchar(100) DEFAULT NULL,
  contact1_designation varchar(100) DEFAULT NULL,
  contact1_mobile varchar(15) DEFAULT NULL,
  contact1_email varchar(150) DEFAULT NULL,
  contact2_name varchar(100) DEFAULT NULL,
  contact2_designation varchar(100) DEFAULT NULL,
  contact2_mobile varchar(15) DEFAULT NULL,
  contact2_email varchar(150) DEFAULT NULL,
  contact3_name varchar(100) DEFAULT NULL,
  contact3_designation varchar(100) DEFAULT NULL,
  contact3_mobile varchar(15) DEFAULT NULL,
  contact3_email varchar(150) DEFAULT NULL,
  bank_name varchar(150) DEFAULT NULL,
  branch varchar(150) DEFAULT NULL,
  branch_address varchar(255) DEFAULT NULL,
  account_number varchar(30) DEFAULT NULL,
  ifsc_code varchar(20) DEFAULT NULL,
  nature_of_business text,
  product_category varchar(255) DEFAULT NULL,
  years_of_experience int DEFAULT NULL,
  gst_certificate varchar(255) DEFAULT NULL,
  pan_card varchar(255) DEFAULT NULL,
  cancelled_cheque varchar(255) DEFAULT NULL,
  msme_certificate varchar(255) DEFAULT NULL,
  msme_status varchar(50) DEFAULT NULL,
  incorporation_certificate varchar(255) DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  org_id int NOT NULL DEFAULT '1',
  PRIMARY KEY (vendor_id)
);

CREATE TABLE IF NOT EXISTS weekly_tasks (
  task_id int NOT NULL AUTO_INCREMENT,
  week_id varchar(15) DEFAULT NULL,
  task_date date NOT NULL,
  project_id varchar(20) NOT NULL,
  project_name varchar(100) NOT NULL,
  task_name text NOT NULL,
  replacement_task text,
  employee_id varchar(20) NOT NULL,
  emp_status enum('not started','working','completed','suspended') DEFAULT 'not started',
  emp_comment text,
  sup_status enum('completed','add on','re-work','incomplete') DEFAULT 'incomplete',
  sup_comment text,
  sup_review_status enum('pending','approved','struck','suspended_review') DEFAULT 'pending',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  star_rating tinyint unsigned DEFAULT NULL COMMENT 'Rating out of 5',
  parent_task_id int DEFAULT NULL,
  PRIMARY KEY (task_id),
  KEY fk_parent_task (parent_task_id),
  CONSTRAINT fk_parent_task FOREIGN KEY (parent_task_id) REFERENCES weekly_tasks (task_id)
);
CREATE TABLE IF NOT EXISTS leave_types (
  id int NOT NULL AUTO_INCREMENT,
  org_id int NOT NULL,
  type_key varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  display_name varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  gender enum('Male','Female','Other','All') COLLATE utf8mb4_general_ci DEFAULT 'All',
  min_age int DEFAULT NULL,
  max_age int DEFAULT NULL,
  is_active tinyint(1) DEFAULT '1',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_leave_types_org_key (org_id,type_key),
  KEY idx_leave_types_org (org_id)
);
CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_name VARCHAR(255) NOT NULL,
  company_gst VARCHAR(50),
  company_pan VARCHAR(50),
  company_address TEXT,
  country VARCHAR(100),
  state VARCHAR(100),
  project_poc_name VARCHAR(255),
  project_poc_contact VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE employee_exit_requests1 (
  id bigint NOT NULL AUTO_INCREMENT,
  org_id bigint NOT NULL,
  employee_id varchar(20) NOT NULL,
  reason varchar(100) NOT NULL,
  exit_type enum('VOLUNTARY','EARLY_RELEASE') NOT NULL DEFAULT 'VOLUNTARY',
  other_reason text,
  employee_comment text,
  proposed_lwd date NOT NULL,
  applied_at datetime DEFAULT CURRENT_TIMESTAMP,
  supervisor_status enum('PENDING','APPROVED','REJECTED','DISCUSS') DEFAULT 'PENDING',
  supervisor_recommended_lwd date DEFAULT NULL,
  supervisor_comment text,
  supervisor_action_at datetime DEFAULT NULL,
  supervisor_action_by varchar(20) DEFAULT NULL,
  hr_status enum('PENDING','APPROVED','REJECTED','DISCUSS') DEFAULT 'PENDING',
  hr_final_lwd date DEFAULT NULL,
  hr_comment text,
  leave_policy enum('all','sick_only','none') DEFAULT NULL,
  hr_action_at datetime DEFAULT NULL,
  hr_action_by varchar(20) DEFAULT NULL,
  withdrawal_requested_at datetime DEFAULT NULL,
  withdrawal_reason text,
  withdrawal_supervisor_status enum('PENDING','APPROVED','REJECTED') DEFAULT NULL,
  withdrawal_hr_status enum('PENDING','APPROVED','REJECTED') DEFAULT NULL,
  is_active tinyint(1) DEFAULT '1',
  final_outcome enum('RESIGNED','WITHDRAWN','REJECTED','CANCELLED') DEFAULT NULL,
  final_lwd date DEFAULT NULL,
  kt_proposed_date date DEFAULT NULL,
  assets_proposed_date date DEFAULT NULL,
  proposed_dates_submitted_at datetime DEFAULT NULL,
  kt_planned_date date DEFAULT NULL,
  assets_return_planned_date date DEFAULT NULL,
  kt_completed tinyint(1) DEFAULT '0',
  assets_returned tinyint(1) DEFAULT '0',
  clearance_completed_at datetime DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  hr_ratings json DEFAULT NULL COMMENT 'HR star ratings as JSON',
  hr_evaluation_comments text COMMENT 'Detailed HR remarks during final approval',
  PRIMARY KEY (id),
  KEY idx_org_employee (org_id,employee_id),
  KEY idx_org_active (org_id,is_active),
  KEY idx_supervisor_pending (`org_id`,`supervisor_status`),
  KEY idx_hr_pending (`org_id`,`hr_status`)
) ;

CREATE TABLE employee_exit_clearance_items (
  id bigint NOT NULL AUTO_INCREMENT,
  org_id bigint NOT NULL,
  exit_request_id bigint NOT NULL,
  item_type enum('KT','ASSET') NOT NULL,
  title varchar(200) NOT NULL,
  planned_date date DEFAULT NULL,
  description text,
  actual_completed_date date DEFAULT NULL,
  status enum('pending','in_progress','completed','issue') DEFAULT 'pending',
  attached_files json DEFAULT NULL,
  supervisor_approved tinyint DEFAULT '0',
  supervisor_approved_at datetime DEFAULT NULL,
  supervisor_comment text,
  hr_approved tinyint DEFAULT '0',
  hr_approved_at datetime DEFAULT NULL,
  hr_comment text,
  created_by varchar(20) NOT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exit_type (exit_request_id,item_type),
  KEY idx_org_exit (org_id,exit_request_id),
  KEY idx_pending_kt (exit_request_id,item_type,status),
  CONSTRAINT employee_exit_clearance_items_ibfk_1 FOREIGN KEY (exit_request_id) REFERENCES employee_exit_requests1 (id) ON DELETE CASCADE
) ;

CREATE TABLE form_templates (
  id int NOT NULL AUTO_INCREMENT,
  org_id int unsigned DEFAULT NULL,
  form_name varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  form_json json NOT NULL,
  layout varchar(10) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'one',
  form_type enum('employee_only','employee_supervisor') COLLATE utf8mb4_general_ci DEFAULT 'employee_only',
  active_from date DEFAULT NULL,
  active_to date DEFAULT NULL,
  active_until datetime DEFAULT NULL,
  created_by int DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_form_type (form_type),
  KEY idx_active_until (active_until),
  KEY idx_org_id (org_id)
) ;

CREATE TABLE form_assignments (
  id int NOT NULL AUTO_INCREMENT,
  form_id int NOT NULL,
  org_id int unsigned DEFAULT NULL,
  assigned_to_type enum('EMPLOYEE','DEPARTMENT','SUPERVISOR') COLLATE utf8mb4_general_ci NOT NULL,
  assigned_to_id varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  assigned_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY form_id (form_id),
  KEY idx_org_id (org_id),
  CONSTRAINT form_assignments_ibfk_1 FOREIGN KEY (form_id) REFERENCES form_templates (id) ON DELETE CASCADE
) ;

CREATE TABLE form_responses1 (
  id int NOT NULL AUTO_INCREMENT,
  form_id int NOT NULL,
  employee_id varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  org_id int DEFAULT NULL,
  response_json json DEFAULT NULL,
  submitted_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ;

CREATE TABLE org_sup_project_visibility (
  org_id varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  visibility_mode enum('all','assigned_only') CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'assigned_only',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT 'Employee ID or name who last updated (supervisor-driven)',
  PRIMARY KEY (org_id),
  KEY idx_sup_visibility_mode (`visibility_mode`)
);

CREATE TABLE org_work_hours (
  org_id int NOT NULL,
  work_hours int NOT NULL,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (org_id)
) ;

CREATE TABLE org_project_visibility (
  org_id varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  visibility_mode enum('all','assigned_only') COLLATE utf8mb4_general_ci DEFAULT 'assigned_only',
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (org_id)
) ;

CREATE TABLE supervisor_assignment_settings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  org_id BIGINT NOT NULL,
  department_id BIGINT NULL,
  rank_mode ENUM('TOP_N', 'ALL_ABOVE') NOT NULL DEFAULT 'TOP_N',
  above_rank_count INT NULL,
  department_scope ENUM('SAME_DEPARTMENT', 'ANY_DEPARTMENT') NOT NULL DEFAULT 'SAME_DEPARTMENT',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_org_dept_active (org_id, department_id, is_active)
);

CREATE TABLE sub_orgs (
    id INT NOT NULL AUTO_INCREMENT,
    org_id INT NOT NULL,

    name VARCHAR(255) NOT NULL,
    code VARCHAR(100) DEFAULT NULL,
    description TEXT DEFAULT NULL,

    status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',

    created_by VARCHAR(100) DEFAULT NULL,
    updated_by VARCHAR(100) DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT uq_sub_org_name_per_org
        UNIQUE (org_id, name),

    CONSTRAINT uq_sub_org_code_per_org
        UNIQUE (org_id, code)
);

CREATE TABLE recruitment_candidates (
  id int NOT NULL AUTO_INCREMENT,
  org_id int DEFAULT NULL,
  name varchar(255)  DEFAULT NULL,
  email varchar(255)  DEFAULT NULL,
  phone varchar(50)  DEFAULT NULL,
  applied_position varchar(255)  DEFAULT NULL,
  department varchar(255)  DEFAULT NULL,
  skills mediumtext ,
  current_ctc decimal(10,2) DEFAULT NULL,
  expected_ctc decimal(10,2) DEFAULT NULL,
  notice_period varchar(100)  DEFAULT NULL,
  total_experience varchar(100)  DEFAULT NULL,
  status varchar(100)  DEFAULT 'Applied',
  source varchar(255)  DEFAULT NULL,
  resume_url text ,
  documents json DEFAULT NULL,
  offer_ctc decimal(12,2) DEFAULT NULL,
  offer_letter_url text ,
  joining_date date DEFAULT NULL,
  offer_decision VARCHAR(50) NOT NULL DEFAULT 'Pending',
  offer_concern TEXT NULL,
  offer_response_at DATETIME NULL,
  offer_response_token_hash CHAR(64) NULL,
  offer_response_token_expires_at DATETIME NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_offer_response_token_hash (offer_response_token_hash)
);


CREATE TABLE recruitment_assessments (
  id int NOT NULL AUTO_INCREMENT,
  recruitment_candidate_id int NOT NULL,
  org_id int NOT NULL,
  round_name varchar(100)  NOT NULL,
  interview_date datetime DEFAULT NULL,
  interview_link text ,
  send_interview_email tinyint(1) DEFAULT 0,
  email_body longtext ,
  email_subject text ,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE recruitment_assessment_feedback (
  id int NOT NULL AUTO_INCREMENT,
  assessment_id int NOT NULL,
  recruitment_candidate_id int NOT NULL,
  org_id int NOT NULL,
  interviewer_id varchar(100)  NOT NULL,
  score int DEFAULT NULL,
  decision varchar(50)  DEFAULT NULL,
  feedback longtext ,
  submitted_at timestamp NULL DEFAULT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_assessment_interviewer (assessment_id,interviewer_id),
  UNIQUE KEY unique_feedback (assessment_id,interviewer_id),
  KEY idx_assessment (assessment_id),
  KEY idx_candidate (recruitment_candidate_id),
  KEY idx_org (org_id),
  KEY idx_interviewer (interviewer_id),
  CONSTRAINT fk_feedback_assessment FOREIGN KEY (assessment_id) REFERENCES recruitment_assessments (id) ON DELETE CASCADE
);


CREATE TABLE recruitment_assessment_interviewers (
  id int NOT NULL AUTO_INCREMENT,
  assessment_id int NOT NULL,
  interviewer_id varchar(100)  NOT NULL,
  created_at timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY assessment_id (assessment_id),
  CONSTRAINT recruitment_assessment_interviewers_ibfk_1 FOREIGN KEY (assessment_id) REFERENCES recruitment_assessments (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_requests (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    request_code VARCHAR(40) NOT NULL,

    org_id INT UNSIGNED NOT NULL,

    employee_id VARCHAR(20) NOT NULL,

    request_type VARCHAR(50) NOT NULL,

    title VARCHAR(255) NOT NULL,

    thread_id INT DEFAULT NULL,

    current_status VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED',

    current_stage VARCHAR(50) NOT NULL DEFAULT 'SUPERVISOR_APPROVAL',

    current_assignee_id VARCHAR(20) DEFAULT NULL,

    current_assignee_role VARCHAR(50) DEFAULT NULL,

    details_json JSON DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    completed_at DATETIME DEFAULT NULL,

    PRIMARY KEY (id),

    UNIQUE KEY uq_employee_request_code
        (org_id, request_code),

    KEY idx_employee_requests_employee
        (org_id, employee_id),

    KEY idx_employee_requests_status
        (org_id, current_status),

    KEY idx_employee_requests_assignee
        (org_id, current_assignee_id),

    KEY idx_employee_requests_type
        (org_id, request_type),

    KEY idx_employee_requests_thread
        (thread_id),

    CONSTRAINT fk_employee_request_thread
        FOREIGN KEY (thread_id)
        REFERENCES threads(id)
        ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS employee_request_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    request_id BIGINT UNSIGNED NOT NULL,

    event_type VARCHAR(80) NOT NULL,

    stage VARCHAR(50) DEFAULT NULL,

    actor_id VARCHAR(20) DEFAULT NULL,

    actor_role VARCHAR(50) DEFAULT NULL,

    message VARCHAR(1000) DEFAULT NULL,

    metadata JSON DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    KEY idx_request_events_request
        (request_id),

    KEY idx_request_events_created
        (request_id, created_at),

    CONSTRAINT fk_request_events_request
        FOREIGN KEY (request_id)
        REFERENCES employee_requests(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_request_attachments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    request_id BIGINT UNSIGNED NOT NULL,

    uploaded_by VARCHAR(20) NOT NULL,

    file_name VARCHAR(512) NOT NULL,

    file_path VARCHAR(1024) NOT NULL,

    mime_type VARCHAR(128) DEFAULT NULL,

    file_size BIGINT DEFAULT 0,

    purpose VARCHAR(100) DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    KEY idx_request_attachments_request
        (request_id),

    CONSTRAINT fk_request_attachments_request
        FOREIGN KEY (request_id)
        REFERENCES employee_requests(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_service_notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    request_id BIGINT UNSIGNED NULL,
    user_id VARCHAR(100) NOT NULL,

    notification_type VARCHAR(30) NOT NULL DEFAULT 'NOTIFICATION',

    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,

    metadata JSON NULL,

    is_read TINYINT(1) NOT NULL DEFAULT 0,
    read_at DATETIME NULL,

    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    INDEX idx_esn_user_created (
        user_id,
        created_at
    ),

    INDEX idx_esn_user_read (
        user_id,
        is_read
    ),

    INDEX idx_esn_request (
        request_id
    ),

    INDEX idx_esn_type (
        notification_type
    )
);

CREATE TABLE work_locations (
    id INT NOT NULL AUTO_INCREMENT,
    org_id INT NOT NULL,
    name VARCHAR(150) NOT NULL,
    requires_where TINYINT(1) NOT NULL DEFAULT 0,
    status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_work_location_org_name (org_id, name),
    INDEX idx_work_location_org_status (org_id, status)
);

CREATE TABLE IF NOT EXISTS organization_mail_settings (
  org_id INT UNSIGNED NOT NULL PRIMARY KEY,
  mail_domain VARCHAR(253) NULL,
  email_format VARCHAR(24) NOT NULL DEFAULT 'first.last',
  default_quota_mib INT UNSIGNED NOT NULL DEFAULT 1024,
  mailbox_active TINYINT(1) NOT NULL DEFAULT 1,
  auto_provision_enabled TINYINT(1) NOT NULL DEFAULT 0,
  last_connection_test_at DATETIME NULL,
  last_successful_connection_test_at DATETIME NULL,
  last_connection_test_status VARCHAR(16) NULL,
  last_connection_test_message VARCHAR(255) NULL,
  updated_by VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employee_email_aliases (
  alias_email VARCHAR(254) NOT NULL PRIMARY KEY,
  employee_id VARCHAR(20) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_employee_email_alias_employee (employee_id)
);

CREATE TABLE IF NOT EXISTS employee_mail_provisioning (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(20) NOT NULL,
  requested_email VARCHAR(254) NOT NULL,
  previous_hrms_email VARCHAR(254) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'queued',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  mailcow_created TINYINT(1) NOT NULL DEFAULT 0,
  mailcow_http_status SMALLINT UNSIGNED NULL,
  error_code VARCHAR(80) NULL,
  error_message VARCHAR(500) NULL,
  initiated_by VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_employee_mail_provisioning_employee (employee_id),
  INDEX idx_employee_mail_provisioning_status (status, updated_at)
);

CREATE TABLE IF NOT EXISTS employee_mail_provisioning_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provisioning_id BIGINT UNSIGNED NOT NULL,
  operation VARCHAR(40) NOT NULL,
  requested_email VARCHAR(254) NOT NULL,
  status VARCHAR(32) NOT NULL,
  mailcow_http_status SMALLINT UNSIGNED NULL,
  error_code VARCHAR(80) NULL,
  safe_message VARCHAR(500) NULL,
  initiated_by VARCHAR(20) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_employee_mail_provision_events_job (provisioning_id, created_at)
);
