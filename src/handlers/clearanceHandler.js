

// src/handlers/clearanceHandler.js (correct version after fix)
const service = require("../services/clearanceService");

exports.getItems = async (req, res) => {
  const orgId = req.headers["x-org-id"];
  const { exitId } = req.params;
  console.log("\n=== GET ITEMS START ===");
  console.log("[getItems] orgId:", orgId, "exitId:", exitId);
  try {
    const data = await service.getItems(orgId, exitId);
    console.log("[getItems] Found items:", data.length);
    if (data.length > 0) {
      console.log("[getItems] First item sample:", {
        id: data[0].id,
        title: data[0].title,
        item_type: data[0].item_type,
        attached_files: data[0].attached_files
      });
    }
    console.log("=== GET ITEMS END (SUCCESS) ===\n");
    res.json({ success: true, data });
  } catch (err) {
    console.error("[getItems] ERROR:", err);
    console.log("=== GET ITEMS END (ERROR) ===\n");
    res.status(500).json({ error: err.message });
  }
};

exports.getAssetReturnDate = async (req, res) => {
  try {
    const orgId = req.headers["x-org-id"];
    const { exitId } = req.params;
    if (!orgId || !exitId) {
      return res.status(400).json({ success: false, error: "Organization and exit request are required" });
    }

    const returnDate = await service.getAssetReturnDate(orgId, exitId);
    return res.json({ success: true, data: { returnDate } });
  } catch (err) {
    console.error("[getAssetReturnDate] ERROR:", err);
    return res.status(400).json({ success: false, error: err.message });
  }
};

exports.addItem = async (req, res) => {
  const orgId = req.headers["x-org-id"];
  const createdBy = req.headers["x-employee-id"];
  const id = await service.addItem({ ...req.body, orgId, createdBy });
  res.status(201).json({ success: true, itemId: id });
};

exports.updateStatus = async (req, res) => {
  const orgId = req.headers["x-org-id"];
  await service.updateStatus(orgId, req.params.itemId, req.body.status);
  res.json({ success: true });
};

exports.approveItem = async (req, res) => {
  try {
    const orgId = req.headers["x-org-id"];
    const approverEmployeeId = req.headers["x-employee-id"];
    const { itemId } = req.params;
    const { approved, approvalAs } = req.body;

    if (!orgId || !itemId || approved === undefined || !approverEmployeeId || !approvalAs) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    const success = await service.approveItem(
      orgId,
      itemId,
      approved,
      approverEmployeeId,
      approvalAs
    );

    res.json({ 
      success: true, 
      message: `${approvalAs} approval updated successfully` 
    });
  } catch (err) {
    console.error("Approve item handler error:", err);
    res.status(500).json({ 
      error: err.message || "Failed to update approval" 
    });
  }
};


exports.finalizeExit = async (req, res) => {
  const orgId = req.headers["x-org-id"];
  const { exitId } = req.body;

  try {
    await service.finalizeExit(orgId, exitId);
    res.json({ 
      success: true, 
      message: "Exit finalized and employee marked as Inactive" 
    });
  } catch (err) {
    console.error("[FINALIZE HANDLER ERROR]", err);
    res.status(500).json({ 
      error: err.message || "Failed to finalize exit" 
    });
  }
};

// That's it — no more code in this file