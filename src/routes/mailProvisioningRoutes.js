const express = require("express");
const router = express.Router();
const handler = require("../handlers/mailProvisioningHandler");
router.get("/admin/mail/connection", (req, res) =>
  handler.handle(req, res, "connection"),
);
router.get("/admin/mail/domains", (req, res) =>
  handler.handle(req, res, "domains"),
);
router.get("/admin/mail/settings", (req, res) =>
  handler.handle(req, res, "settings:get"),
);
router.put("/admin/mail/settings", (req, res) =>
  handler.handle(req, res, "settings:save"),
);
router.get("/admin/mail/employees", (req, res) =>
  handler.handle(req, res, "employees"),
);
router.post("/admin/mail/preview", (req, res) =>
  handler.handle(req, res, "preview"),
);
router.post("/admin/mail/provision", (req, res) =>
  handler.handle(req, res, "provision"),
);
router.get("/admin/mail/employees/:employeeId/history", (req, res) =>
  handler.handle(req, res, "history"),
);
router.put("/admin/mail/employees/:employeeId/proposed-email", (req, res) =>
  handler.handle(req, res, "proposal:update"),
);
router.post("/admin/mail/employees/:employeeId/cancel", (req, res) =>
  handler.handle(req, res, "cancel"),
);
router.post("/admin/mail/employees/:employeeId/unlink", (req, res) =>
  handler.handle(req, res, "unlink"),
);
router.post("/admin/mail/employees/:employeeId/link", (req, res) =>
  handler.handle(req, res, "link"),
);
router.put("/admin/mail/employees/:employeeId/verification", (req, res) =>
  handler.handle(req, res, "verification"),
);
module.exports = router;
