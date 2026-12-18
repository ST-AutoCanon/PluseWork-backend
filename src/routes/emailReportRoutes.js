const express = require("express");
const router = express.Router();
const emailReports = require("../services/emailReportService");
const { getOrgIdFromReq, runWithOrgId } = require("../utils/requestContext");

function parseReportSources(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

router.use((req, res, next) => {
  const orgId = getOrgIdFromReq(req);
  if (!orgId) return res.status(400).json({ message: "x-org-id is required" });
  req.emailReportOrgId = String(orgId);
  return runWithOrgId(String(orgId), next);
});

router.get("/options", async (req, res) => {
  try {
    return res.json(await emailReports.getOptions(req.emailReportOrgId));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.post("/groups", async (req, res) => {
  try {
    return res
      .status(201)
      .json(await emailReports.createGroup(req.emailReportOrgId, req.body));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.put("/groups/:id", async (req, res) => {
  try {
    return res.json(
      await emailReports.updateGroup(
        req.emailReportOrgId,
        req.params.id,
        req.body,
      ),
    );
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.delete("/groups/:id", async (req, res) => {
  try {
    await emailReports.deleteGroup(req.emailReportOrgId, req.params.id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/", async (req, res) => {
  try {
    return res.json(await emailReports.listSchedules(req.emailReportOrgId));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/preview", async (req, res) => {
  try {
    const config = {
      ...req.query,
      fields: String(req.query.fields || "").split(","),
      reportSources: parseReportSources(req.query.reportSources),
      departments: [],
      reportDepartments: String(req.query.departments || "")
        .split(",")
        .filter(Boolean),
      projects: String(req.query.projects || "")
        .split(",")
        .filter(Boolean),
    };
    const rows = await emailReports.getReportRows(req.emailReportOrgId, config);
    const previewRows =
      config.reportType === "custom_all"
        ? config.reportSources.flatMap((source) =>
            rows
              .filter((row) => row.report_type === source.reportLabel)
              .slice(0, 100),
          )
        : rows.slice(0, 100);
    return res.json({ rows: previewRows, totalRows: rows.length });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.get("/download", async (req, res) => {
  try {
    const config = {
      ...req.query,
      fields: String(req.query.fields || "").split(","),
      reportSources: parseReportSources(req.query.reportSources),
      departments: [],
      reportDepartments: String(req.query.departments || "")
        .split(",")
        .filter(Boolean),
      projects: String(req.query.projects || "")
        .split(",")
        .filter(Boolean),
    };
    const workbook = await emailReports.createAttachment(
      req.emailReportOrgId,
      config,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${config.reportType}_report.xlsx"`,
    );
    return res.send(workbook);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.get("/download-pdf", async (req, res) => {
  try {
    const config = {
      ...req.query,
      fields: String(req.query.fields || "").split(","),
      reportSources: parseReportSources(req.query.reportSources),
      projects: String(req.query.projects || "")
        .split(",")
        .filter(Boolean),
    };
    const pdf = await emailReports.createPdfAttachment(
      req.emailReportOrgId,
      config,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${config.reportType}_report.pdf"`,
    );
    return res.send(pdf);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.post("/test", async (req, res) => {
  try {
    return res.json(
      await emailReports.deliverReport(req.emailReportOrgId, req.body),
    );
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const id = await emailReports.saveSchedule(
      req.emailReportOrgId,
      req.body,
      req.headers["x-employee-id"],
    );
    return res.status(req.body.id ? 200 : 201).json({ id });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const pool = await require("../db/tenantPoolManager").getTenantPoolByOrgId(
      req.emailReportOrgId,
    );
    await pool.query("DELETE FROM email_report_schedules WHERE id = ?", [
      req.params.id,
    ]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.patch("/:id/status", async (req, res) => {
  try {
    const pool = await require("../db/tenantPoolManager").getTenantPoolByOrgId(
      req.emailReportOrgId,
    );
    await pool.query(
      "UPDATE email_report_schedules SET is_enabled = ? WHERE id = ?",
      [req.body.enabled ? 1 : 0, req.params.id],
    );
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

module.exports = router;
