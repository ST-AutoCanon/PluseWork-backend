const multer = require("multer");
const path = require("path");
const fs = require("fs");
const upload = require("../utils/multerConfig");
const employeeService = require("../services/employeeService");
const ErrorHandler = require("../utils/errorHandler");
const xlsx = require("xlsx");
const XLSX = require("xlsx");
const db = require("../config");
const queries = require("../constants/empDetailsQueries");
const { isSystemAccountRole } = require("../utils/employeeAccountIdentity");
const {
  getTenantPool,
  sanitizeDbName,
  getTenantPoolByOrgId,
} = require("../db/tenantPoolManager");

const getWebPath = (fullPath) => {
  const relPath = fullPath.split("EmployeeDetails").pop().replace(/\\/g, "/");
  return path.posix.join("/EmployeeDetails", relPath);
};

const mapUploadedFilesToData = (req, data) => {
  if (!req.files) return;

  const uploadedFileFields = new Set();
  const setUploadedUrls = (fileField, urlField, urls) => {
    if (!urls || !urls.length) return;
    data[urlField] = urls;
    uploadedFileFields.add(urlField);
  };

  const filesByField = Array.isArray(req.files)
    ? req.files.reduce((acc, f) => {
        const raw = String(f.fieldname || "");
        const base = raw
          .replace(/\[\]$/, "")
          .replace(/\[\d+\]\[(?:doc|file)\]$/, "");
        acc[base] = acc[base] || [];
        acc[base].push(f);
        if (raw !== base) {
          acc[raw] = acc[raw] || [];
          acc[raw].push(f);
        }
        return acc;
      }, {})
    : req.files;

  if (Array.isArray(req.files)) {
    for (const f of req.files) {
      try {
        const bm = String(f.fieldname || "").match(
          /^(experience|additional_certs)\[(\d+)\]\[(doc|file)\]$/,
        );
        if (bm) {
          const type = bm[1];
          const idx = Number(bm[2]);
          const web = getWebPath(f.path);
          if (!Array.isArray(data[type])) data[type] = [];
          if (!data[type][idx]) data[type][idx] = {};
          if (type === "experience") {
            data[type][idx].doc_urls = data[type][idx].doc_urls || [];
            data[type][idx].doc_urls.push(web);
          } else if (type === "additional_certs") {
            data[type][idx].file_urls = data[type][idx].file_urls || [];
            data[type][idx].file_urls.push(web);
          }
        }
      } catch (e) {
        console.warn(
          "[mapUploadedFilesToData] bracket mapping failed",
          e && e.message,
        );
      }
    }
  }

  const single = (key) =>
    filesByField[key]?.[0] ? getWebPath(filesByField[key][0].path) : null;

  const multiple = (key) => {
    const arr = filesByField[key];
    if (!arr || !arr.length) return null;
    const mapped = arr.map((f) => getWebPath(f.path));
    return Array.from(new Set(mapped));
  };

  [
    ["photo", "photo_url"],
    ["aadhaar_doc", "aadhaar_doc_url"],
    ["pan_doc", "pan_doc_url"],
    ["passport_doc", "passport_doc_url"],
    ["driving_license_doc", "driving_license_doc_url"],
    ["voter_id_doc", "voter_id_doc_url"],
    ["spouse_gov_doc", "spouse_gov_doc_url"],
    ["father_gov_doc", "father_gov_doc_url"],
    ["mother_gov_doc", "mother_gov_doc_url"],
    ["child1_gov_doc", "child1_gov_doc_url"],
    ["child2_gov_doc", "child2_gov_doc_url"],
    ["child3_gov_doc", "child3_gov_doc_url"],
    ["tenth_cert", "tenth_cert_url"],
    ["twelfth_cert", "twelfth_cert_url"],
    ["ug_cert", "ug_cert_url"],
    ["pg_cert", "pg_cert_url"],
    ["resume", "resume_url"],
    ["other_docs", "other_docs_urls"],
  ].forEach(([fileField, urlField]) => {
    setUploadedUrls(fileField, urlField, multiple(fileField));
  });

  data._uploadedFileFields = Array.from(uploadedFileFields);

  try {
    console.debug(
      "[mapUploadedFilesToData] filesByField keys:",
      Object.keys(filesByField),
    );
    for (const rawKey of Object.keys(filesByField)) {
      const baseKey = String(rawKey)
        .replace(/\[\]$/, "")
        .replace(/\[\d+\]\[(?:doc|file)\]$/, "");
      const arr = multiple(rawKey);
      if (!arr || !arr.length) continue;

      const candidateKeys = [];
      if (baseKey === "other_docs") candidateKeys.push("other_docs_urls");
      if (baseKey === "resume") candidateKeys.push("resume_url");
      if (baseKey === "photo") candidateKeys.push("photo_url");
      candidateKeys.push(
        `${baseKey}_url`,
        `${baseKey}_doc_url`,
        `${baseKey}_cert_url`,
        baseKey,
      );

      for (const ck of candidateKeys) {
        if (!ck) continue;
        const cur = data[ck];
        const isEmptyString = typeof cur === "string" && cur.trim() === "";
        if (
          cur === undefined ||
          cur === null ||
          isEmptyString ||
          (Array.isArray(cur) && cur.length === 0)
        ) {
          data[ck] = arr;
          break;
        }
      }
    }
    console.debug("[mapUploadedFilesToData] mapped data file fields", {
      photo_url: data.photo_url,
      resume_url: data.resume_url,
      other_docs_urls: data.other_docs_urls,
    });
  } catch (e) {
    console.warn("[mapUploadedFilesToData] mapping error", e && e.message);
  }
};

const resolveOrgIdFromReq = (req) => {
  const header =
    req.headers && (req.headers["x-org-id"] || req.headers["x_org_id"]);
  const body = req.body && (req.body.orgId || req.body.org_id);
  const query = req.query && (req.query.orgId || req.query.org_id);
  return header || body || query || null;
};

const canAssignSupportAccount = (req) =>
  ["admin", "hr", "human resources"].includes(
    String(req.session?.user?.role || "")
      .trim()
      .toLowerCase(),
  );

exports.bulkAddEmployees = async (req, res) => {
  if (!req.file) {
    return res
      .status(400)
      .json(
        ErrorHandler.generateErrorResponse(
          400,
          "Excel file is required for bulk upload.",
        ),
      );
  }

  const orgId = resolveOrgIdFromReq(req);
  if (!orgId) {
    console.warn(
      "[bulkAddEmployees] orgId not provided - employees will be created without org association",
    );
  }

  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const employeesData = xlsx.utils.sheet_to_json(worksheet);

    function excelSerialToJSDate(serial) {
      const utc_days = serial - 25569;
      const ms = utc_days * 86400 * 1000;
      return new Date(ms).toISOString().slice(0, 10);
    }

    for (let row of employeesData) {
      if (typeof row.dob === "number") {
        row.dob = excelSerialToJSDate(row.dob);
      }
      if (orgId) {
        row.org_id = row.org_id || orgId;
        row.orgId = row.orgId || orgId;
      }
    }

    fs.unlink(req.file.path, (err) => {
      if (err) console.warn("Temp file removal failed:", err);
    });

    const results = [];
    const errors = [];

    const promises = employeesData.map((employeeData) => {
      return employeeService
        .addFullEmployee(employeeData, {
          bypassOrgLimit: true,
          deferMailProvisioning: true,
        })
        .then((createdEmployee) => {
          results.push({
            email: employeeData.email,
            employee_id: createdEmployee?.employee_id,
            status: "success",
          });
        })
        .catch((err) => {
          console.error(
            `Error adding employee (${employeeData.email}):`,
            err.message || err,
          );
          errors.push({
            email: employeeData.email,
            error: err.message || "Error adding employee",
          });
        });
    });

    await Promise.all(promises);

    if (orgId) {
      const mailProvisioning = require("../services/mailProvisioningService");
      for (const employee of results) {
        try {
          await mailProvisioning.autoProvisionEmployee(
            orgId,
            employee.employee_id,
            req.session?.user?.employeeId || req.session?.user?.id || null,
          );
        } catch (error) {
          console.warn(
            "[bulkAddEmployees] automatic mailbox provisioning did not complete:",
            error?.code || "PROVISIONING_FAILED",
          );
        }
      }
    }

    return res
      .status(207)
      .json(
        ErrorHandler.generateSuccessResponse(
          207,
          "Bulk employee process completed.",
          { added: results, errors },
        ),
      );
  } catch (error) {
    console.error("Bulk employee addition error:", error);
    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(
          500,
          "Failed to add employees in bulk.",
        ),
      );
  }
};

exports.createFullEmployee = async (req, res) => {
  try {
    const data = { ...req.body };
    const raw = req.body || {};
    if (
      Object.prototype.hasOwnProperty.call(raw, "support_account_id") &&
      !canAssignSupportAccount(req)
    ) {
      return res
        .status(403)
        .json(
          ErrorHandler.generateErrorResponse(
            403,
            "Only Admin or HR can assign Support accounts.",
          ),
        );
    }

    mapUploadedFilesToData(req, data);

    const orgId = resolveOrgIdFromReq(req);
    if (orgId) {
      data.org_id = data.org_id || data.orgId || orgId;
      data.orgId = data.orgId || data.org_id || orgId;
    } else {
      console.warn("[createFullEmployee] orgId not provided in request");
    }

    const tenantDb = orgId ? await getTenantPoolByOrgId(orgId) : db;

    const [emailRows] = await tenantDb.execute(queries.CHECK_EMAIL, [
      data.email,
    ]);
    if (emailRows.length) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(
            400,
            "Email already exists. Please use another.",
          ),
        );
    }

    if (!isSystemAccountRole(data.role)) {
      const [persRows] = await tenantDb.execute(queries.CHECK_PERSONAL_DUP, [
        data.aadhaar_number,
        data.pan_number,
      ]);
      if (persRows.length) {
        return res
          .status(400)
          .json(
            ErrorHandler.generateErrorResponse(
              400,
              "Aadhaar/PAN number already exists.",
            ),
          );
      }
    }

    let employee_id;
    let createdEmployee;
    try {
      const resObj = await employeeService.addFullEmployee(data, {
        initiatedBy:
          req.session?.user?.employeeId || req.session?.user?.id || null,
      });
      createdEmployee = resObj;
      employee_id = resObj && resObj.employee_id;
    } catch (svcErr) {
      const msg = svcErr && svcErr.message ? String(svcErr.message) : "";

      if (msg.toLowerCase().includes("employee limit reached")) {
        const clientMessage =
          "Employee limit reached. Please contact your administrator to increase the employee limit.";
        console.warn("[createFullEmployee] org limit reached:", msg);
        return res
          .status(403)
          .json(ErrorHandler.generateErrorResponse(403, clientMessage));
      }

      throw svcErr;
    }

    return res.status(201).json(
      ErrorHandler.generateSuccessResponse(201, "Employee created.", {
        employee_id,
        official_email: createdEmployee?.official_email || null,
        official_email_status:
          createdEmployee?.official_email_status || "unavailable",
      }),
    );
  } catch (err) {
    console.error("[createFullEmployee] error:", err);
    return res
      .status(err.status || 500)
      .json(
        ErrorHandler.generateErrorResponse(
          err.status || 500,
          err.message || "Failed to create employee.",
        ),
      );
  } finally {
  }
};

exports.updateFullEmployee = async (req, res) => {
  try {
    const raw = req.body || {};
    const data = { employee_id: req.params.employeeId, ...raw };
    if (
      Object.prototype.hasOwnProperty.call(raw, "support_account_id") &&
      !canAssignSupportAccount(req)
    ) {
      return res
        .status(403)
        .json(
          ErrorHandler.generateErrorResponse(
            403,
            "Only Admin or HR can assign Support accounts.",
          ),
        );
    }

    mapUploadedFilesToData(req, data);

    const orgId = resolveOrgIdFromReq(req);
    if (orgId) {
      data.org_id = data.org_id || data.orgId || orgId;
      data.orgId = data.orgId || data.org_id || orgId;
    } else {
      console.warn("[updateFullEmployee] orgId not provided in request");
    }

    const tenantDb = orgId ? await getTenantPoolByOrgId(orgId) : db;

    const [emailRows] = await tenantDb.execute(queries.CHECK_EMAIL_UPDATE, [
      data.email,
      data.employee_id,
    ]);
    if (emailRows.length) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(
            400,
            "Email already in use by another employee.",
          ),
        );
    }

    const [persRows] = await tenantDb.execute(
      queries.CHECK_PERSONAL_DUP_UPDATE,
      [data.aadhaar_number, data.pan_number, data.employee_id],
    );
    if (persRows.length) {
      const field =
        persRows[0].aadhaar_number === data.aadhaar_number ? "Aadhaar" : "PAN";
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(
            400,
            `${field} number already in use by another employee.`,
          ),
        );
    }

    await employeeService.editFullEmployee(data);

    return res
      .status(200)
      .json(ErrorHandler.generateSuccessResponse(200, "Employee updated."));
  } catch (err) {
    console.error("[updateFullEmployee] error:", err);
    return res
      .status(err.status || 500)
      .json(
        ErrorHandler.generateErrorResponse(
          err.status || 500,
          err.message || "Failed to update employee.",
        ),
      );
  } finally {
  }
};

exports.listSubOrgs = async (req, res) => {
  try {
    const orgId =
      req.headers["x-org-id"] ||
      req.query.org_id ||
      req.query.orgId ||
      req.body.org_id ||
      req.body.orgId ||
      null;

    if (!orgId) {
      return res
        .status(400)
        .json(ErrorHandler.generateErrorResponse(400, "org_id is required."));
    }

    const tenantDb = await getTenantPoolByOrgId(orgId);

    const [rows] = await tenantDb.execute(
      `
      SELECT id, name
      FROM sub_orgs
      WHERE org_id = ? AND status = 'Active'
      ORDER BY name ASC
      `,
      [orgId],
    );

    return res
      .status(200)
      .json(
        ErrorHandler.generateSuccessResponse(200, "Sub orgs fetched.", rows),
      );
  } catch (err) {
    console.error("[listSubOrgs] error:", err);
    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(
          500,
          err.message || "Failed to fetch sub orgs.",
        ),
      );
  }
};

exports.getFullEmployee = async (req, res) => {
  try {
    const employeeId = req.params.employeeId;
    const orgId =
      resolveOrgIdFromReq(req) || (req.user && req.user.orgId) || null;
    if (!orgId) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(400, "Missing x-org-id header"),
        );
    }
    const profile = await employeeService.getFullEmployee(employeeId, orgId);

    return res
      .status(200)
      .json(
        ErrorHandler.generateSuccessResponse(200, "Employee fetched.", profile),
      );
  } catch (err) {
    console.error("getFullEmployee error:", err);
    return res
      .status(404)
      .json(
        ErrorHandler.generateErrorResponse(
          404,
          err.message || "Employee not found.",
        ),
      );
  }
};

exports.searchEmployees = async (req, res) => {
  try {
    const { search, fromDate, toDate } = req.query;

    const orgId = req.headers["x-org-id"] || req.query.orgId;

    const employees = await employeeService.searchEmployees(
      search,
      fromDate,
      toDate,
      orgId,
    );

    return res
      .status(200)
      .json(ErrorHandler.generateSuccessResponse(200, { data: employees }));
  } catch (error) {
    console.error("Error fetching employees:", error);

    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(500, "Failed to fetch employees"),
      );
  }
};

const BASE_UPLOADS = path.join(__dirname, "../../../EmployeeDetails");

exports.serveEmployeeFile = async (req, res) => {
  try {
    const relativePath = req.params[0];

    const sanitizedPath = relativePath.replace(/\.\./g, "");

    const fullPath = path.join(
      BASE_UPLOADS,
      sanitizedPath.replace(/^EmployeeDetails[\\/]/, ""),
    );

    if (!fs.existsSync(fullPath)) {
      console.warn("[serveEmployeeFile] file does not exist:", fullPath);
      return res
        .status(404)
        .json({ status: "error", message: "File not found" });
    }

    return res.sendFile(fullPath);
  } catch (err) {
    console.error("[serveEmployeeFile] error:", err);
    return res
      .status(500)
      .json({ status: "error", message: "Failed to serve file." });
  }
};

exports.deactivateEmployee = async (req, res) => {
  try {
    const employeeId = req.params.employeeId;
    const orgId =
      resolveOrgIdFromReq(req) || (req.user && req.user.orgId) || null;
    if (!orgId) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(400, "Missing x-org-id header"),
        );
    }
    await employeeService.deactivateEmployee(employeeId, orgId);

    return res
      .status(200)
      .json(
        ErrorHandler.generateSuccessResponse(
          200,
          "Employee deactivated successfully",
        ),
      );
  } catch (error) {
    return res
      .status(400)
      .json(
        ErrorHandler.generateErrorResponse(
          400,
          "Failed to deactivate employee",
        ),
      );
  }
};

exports.listUserRoles = async (req, res) => {
  try {
    const roles = await employeeService.getUserRoles();
    return res.status(200).json({ status: "success", data: roles });
  } catch (err) {
    console.error("listUserRoles error:", err);
    return res
      .status(500)
      .json({ status: "error", message: "Failed to fetch roles" });
  }
};

exports.listSupportAccounts = async (req, res) => {
  const sessionUser = req.session?.user;
  const role = String(sessionUser?.role || "")
    .trim()
    .toLowerCase();
  if (!sessionUser) {
    return res
      .status(401)
      .json(ErrorHandler.generateErrorResponse(401, "Not authenticated."));
  }
  if (!["admin", "hr", "human resources"].includes(role)) {
    return res
      .status(403)
      .json(
        ErrorHandler.generateErrorResponse(
          403,
          "Only Admin or HR can assign Support accounts.",
        ),
      );
  }
  if (!sessionUser.orgId) {
    return res
      .status(400)
      .json(ErrorHandler.generateErrorResponse(400, "Organization is required."));
  }

  try {
    const accounts = await employeeService.listSupportAccounts(
      sessionUser.orgId,
    );
    return res.status(200).json({ status: "success", data: accounts });
  } catch (err) {
    console.error("listSupportAccounts error:", err);
    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(
          500,
          "Failed to fetch Support accounts.",
        ),
      );
  }
};

exports.listPositions = async (req, res) => {
  try {
    const { role } = req.query;
    const orgId = req.headers["x-org-id"] || req.query.orgId;
    const positions = await employeeService.getPositions(role, orgId);
    return res.status(200).json({ status: "success", data: positions });
  } catch (err) {
    console.error("listPositions error:", err);
    return res
      .status(500)
      .json({ status: "error", message: "Failed to fetch positions" });
  }
};

exports.listSupervisorsByPosition = async (req, res) => {
  try {
    const { position, department_id } = req.query;
    const orgId = req.headers["x-org-id"] || req.query.orgId;
    const supervisors = await employeeService.getSupervisorsByPosition(
      position,
      department_id,
      orgId,
    );
    return res.status(200).json({ status: "success", data: supervisors });
  } catch (err) {
    console.error("listSupervisorsByPosition error:", err);
    return res
      .status(500)
      .json({ status: "error", message: "Failed to fetch supervisors" });
  }
};

exports.getSupervisorHistory = async (req, res, next) => {
  try {
    const employeeId = req.params.employeeId;
    const orgId =
      resolveOrgIdFromReq(req) || (req.user && req.user.orgId) || null;
    if (!orgId) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(400, "Missing x-org-id header"),
        );
    }
    const history = await employeeService.getSupervisorHistory(
      employeeId,
      orgId,
    );

    return res.json(
      ErrorHandler.generateSuccessResponse(200, "History fetched.", {
        history,
      }),
    );
  } catch (err) {
    next(err);
  }
};

exports.uploadInsuranceFolder = async (req, res) => {
  try {
    const db = await getTenantPoolByOrgId(req.headers["x-org-id"]);
    const uploadType = req.body.uploadType || "Insurance";

    const success = [];
    const failed = [];

    for (const file of req.files) {
      try {
        let employee;
        let employeeId;
        let isPartB = false;

        if (uploadType === "Insurance") {
          // Expected:
          // EmpNo_STS000005_R93754154.pdf

          const match = file.originalname.match(/^EmpNo_(STS\d+)_/i);

          if (!match) {
            failed.push({
              file: file.originalname,
              reason: "Invalid filename format",
            });
            continue;
          }

          const rawEmployeeId = match[1];

          employeeId =
            rawEmployeeId.substring(0, 3) + "-" + rawEmployeeId.substring(3);

          console.log({
            file: file.originalname,
            rawEmployeeId,
            employeeId,
          });

          const [rows] = await db.query(queries.GET_EMPLOYEE_BY_CODE, [
            employeeId,
          ]);

          if (!rows.length) {
            failed.push({
              file: file.originalname,
              employeeId,
              reason: "Employee ID not found in database",
            });
            continue;
          }

          employee = rows[0];
        } else {
          // Supports:
          // AKDPV6370K_2026-27.pdf          -> Part A
          // AKDPV6370K_PARTB_2026-27.pdf    -> Part B

          const match = file.originalname.match(/^([A-Z]{5}[0-9]{4}[A-Z])_/i);

          if (!match) {
            failed.push({
              file: file.originalname,
              reason: "Invalid Form16 filename format",
            });
            continue;
          }

          const panNumber = match[1].toUpperCase();

          isPartB = /_PARTB_/i.test(file.originalname);

          console.log({
            file: file.originalname,
            panNumber,
            form16Part: isPartB ? "Part B" : "Part A",
          });

          const [rows] = await db.query(queries.GET_EMPLOYEE_BY_PAN, [
            panNumber,
          ]);

          if (!rows.length) {
            failed.push({
              file: file.originalname,
              reason: `PAN ${panNumber} not found in database`,
            });
            continue;
          }

          employee = rows[0];
          employeeId = employee.employee_id;
        }

        const employeeFolder = path.join(
          BASE_UPLOADS,
          String(req.headers["x-org-id"]),
          employee.email,
        );

        await fs.promises.mkdir(employeeFolder, {
          recursive: true,
        });

        const destFile = path.join(employeeFolder, file.originalname);

        // Delete old document if exists
        if (uploadType === "Insurance") {
          if (employee.insurance_doc) {
            try {
              const oldFile = webUrlToFullPath(employee.insurance_doc);

              if (oldFile && fs.existsSync(oldFile)) {
                fs.unlinkSync(oldFile);
              }
            } catch (e) {
              console.warn(
                "Failed deleting old insurance document:",
                e.message,
              );
            }
          }
        } else {
          const existingDoc = isPartB
            ? employee.form16_part_b_doc
            : employee.form16_part_a_doc;

          if (existingDoc) {
            try {
              const oldFile = webUrlToFullPath(existingDoc);

              if (oldFile && fs.existsSync(oldFile)) {
                fs.unlinkSync(oldFile);
              }
            } catch (e) {
              console.warn(
                `Failed deleting old Form16 ${isPartB ? "Part B" : "Part A"} document:`,
                e.message,
              );
            }
          }
        }

        await fs.promises.rename(file.path, destFile);

        const documentUrl = `/EmployeeDetails/${req.headers["x-org-id"]}/${employee.email}/${file.originalname}`;

        let updateResult;

        if (uploadType === "Insurance") {
          [updateResult] = await db.query(
            queries.UPDATE_EMPLOYEE_INSURANCE_DOC,
            [documentUrl, employeeId],
          );
        } else {
          if (isPartB) {
            [updateResult] = await db.query(
              queries.UPDATE_EMPLOYEE_FORM16_PART_B_DOC,
              [documentUrl, employeeId],
            );
          } else {
            [updateResult] = await db.query(
              queries.UPDATE_EMPLOYEE_FORM16_PART_A_DOC,
              [documentUrl, employeeId],
            );
          }
        }

        if (updateResult.affectedRows === 0) {
          throw new Error(`Failed to update ${uploadType} document`);
        }

        console.log({
          originalname: file.originalname,
          path: file.path,
          destination: file.destination,
          filename: file.filename,
        });

        success.push({
          employeeId,
          email: employee.email,
          uploadedFile: file.originalname,
          documentUrl,
          uploadType,
        });
      } catch (err) {
        failed.push({
          file: file.originalname,
          reason: err.message,
        });
      }
    }

    const reportData = [
      ...success.map((item) => ({
        Status: "Success",
        Upload_Type: item.uploadType,
        Employee_ID: item.employeeId,
        Email: item.email,
        File_Name: item.uploadedFile,
        Document_Path: item.documentUrl,
        Reason: "",
      })),

      ...failed.map((item) => ({
        Status: "Failed",
        Upload_Type: uploadType,
        Employee_ID: item.employeeId || "",
        Email: "",
        File_Name: item.file,
        Document_Path: "",
        Reason: item.reason,
      })),
    ];

    const worksheet = XLSX.utils.json_to_sheet(reportData);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      `${uploadType} Upload Report`,
    );

    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${uploadType}_Upload_Report.xlsx"`,
    );

    return res.send(buffer);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.listWorkLocations = async (req, res) => {
  try {
    const orgId =
      req.headers["x-org-id"] ||
      req.query.org_id ||
      req.query.orgId ||
      req.body?.org_id ||
      req.body?.orgId ||
      null;

    if (!orgId) {
      return res
        .status(400)
        .json(ErrorHandler.generateErrorResponse(400, "org_id is required."));
    }

    const locations = await employeeService.getWorkLocations(orgId);

    return res
      .status(200)
      .json(
        ErrorHandler.generateSuccessResponse(
          200,
          "Work locations fetched.",
          locations,
        ),
      );
  } catch (err) {
    console.error("[listWorkLocations] error:", err);

    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(
          500,
          err.message || "Failed to fetch work locations.",
        ),
      );
  }
};
