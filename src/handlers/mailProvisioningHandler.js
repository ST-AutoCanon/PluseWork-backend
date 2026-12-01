const service = require("../services/mailProvisioningService");
function actorFrom(req) {
  const user = req.session?.user;
  const orgId = user?.orgId || user?.org_id;
  const role = String(user?.role || req.session?.userRole || "").toLowerCase();
  if (
    !user ||
    !orgId ||
    user.isCommonLogin ||
    !["admin", "superadmin"].includes(role)
  )
    return null;
  return { orgId, employeeId: user.employeeId || user.id || null };
}
exports.actorFrom = actorFrom;
function fail(res, error) {
  const status =
    Number(error?.status) ||
    (error?.code === "MAILCOW_NOT_CONFIGURED" ? 503 : 500);
  return res
    .status(status)
    .json({
      status: "error",
      code: error?.code || "MAIL_PROVISIONING_ERROR",
      message: error?.message || "Mail operation failed.",
    });
}
exports.handle = async (req, res, operation) => {
  const actor = actorFrom(req);
  if (!actor)
    return res
      .status(403)
      .json({ status: "error", message: "Admin access is required." });
  try {
    const pool = require("../db/tenantPoolManager").getTenantPoolByOrgId;
    const tenant = await pool(actor.orgId);
    let data;
    if (operation === "connection")
      data = await service.getConnection(tenant, actor.orgId);
    else if (operation === "domains") data = await service.getDomains();
    else if (operation === "settings:get")
      data = await service.settings(tenant, actor.orgId);
    else if (operation === "settings:save")
      data = await service.saveSettings(
        tenant,
        actor.orgId,
        req.body || {},
        actor.employeeId,
      );
    else if (operation === "employees")
      data = await service.listEmployees(tenant, actor.orgId);
    else if (operation === "preview")
      data = await service.preview(tenant, actor.orgId);
    else if (operation === "provision")
      data = await service.provisionBatch(
        actor.orgId,
        req.body?.items,
        actor.employeeId,
      );
    else if (operation === "history")
      data = await service.history(tenant, req.params.employeeId, actor.orgId);
    else if (operation === "proposal:update")
      data = await service.updateProposedEmail(
        actor.orgId,
        req.params.employeeId,
        req.body?.email,
        actor.employeeId,
      );
    else if (operation === "cancel")
      data = await service.cancelPending(
        actor.orgId,
        req.params.employeeId,
        actor.employeeId,
      );
    else if (operation === "unlink")
      data = await service.unlinkMailbox(
        actor.orgId,
        req.params.employeeId,
        actor.employeeId,
      );
    else if (operation === "link")
      data = await service.linkMailbox(
        actor.orgId,
        req.params.employeeId,
        actor.employeeId,
      );
    else if (operation === "verification")
      data = await service.setMailboxVerification(
        actor.orgId,
        req.params.employeeId,
        req.body?.verified,
        req.body?.reason,
        actor.employeeId,
      );
    else
      return res.status(404).json({ status: "error", message: "Not found." });
    return res.json({ status: "success", data });
  } catch (error) {
    return fail(res, error);
  }
};
