const fs = require("fs");
const path = require("path");
const storeService = require("../services/store.service");
const { STORE_PAYMENT_PROOF_DIR } = require("../constants/storeUploadDirectory");

function employeeId(req) {
  const user = req.session?.user || {};
  return (
    user.employeeId ||
    user.employee_id ||
    user.emp_id ||
    user.id
  );
}

function actorId(req) {
  return employeeId(req) || null;
}

function requireOrganizationId(req, res) {
  const user = req.session?.user || {};
  const orgId =
    user.orgId ||
    user.org_id ||
    user.organization_id ||
    req.session?.commonUser?.orgId;
  if (!orgId) {
    res.status(400).json({ message: "Organization ID is required for StorePro" });
    return null;
  }
  return orgId;
}

function sendError(res, error, operation) {
  console.error(`[store][${operation}]`, {
    code: error.code || null,
    message: error.message,
    sqlState: error.sqlState || null,
    stack: error.stack,
  });
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "A record with that value already exists" });
  }
  if (error.code === "ER_ROW_IS_REFERENCED_2") {
    return res.status(409).json({ message: "This record is being used and cannot be deleted" });
  }
  if (error.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({ message: "The selected category does not exist" });
  }
  if (error.code === "ER_NO_SUCH_TABLE") {
    return res.status(500).json({
      message: "Store tables were not found in this organization's tenant database",
    });
  }
  if (error.code === "ER_BAD_FIELD_ERROR") {
    return res.status(500).json({
      message: "Store table columns do not match the expected schema",
    });
  }
  if (["ECONNREFUSED", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST"].includes(error.code)) {
    return res.status(503).json({
      message: "The backend could not connect to the database",
    });
  }
  if (error.code === "ER_DATA_TOO_LONG") {
    return res.status(400).json({
      message: "A value exceeds the length allowed by the Store database schema",
    });
  }
  return res
    .status(error.status || 500)
    .json({
      message:
        error.status && error.status < 500
          ? error.message
          : process.env.NODE_ENV === "development"
            ? error.message
            : `Store ${operation} failed; check the backend log entry [store][${operation}]`,
    });
}

const handlers = {
  async listStoreLocations(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      res.json({
        data: await storeService.getStoreLocations(
          orgId,
          req.query.includeInactive === "true",
        ),
      });
    } catch (error) {
      sendError(res, error, "listStoreLocations");
    }
  },
  async saveStoreLocation(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const data = await storeService.saveStoreLocation(
        orgId,
        req.body || {},
        req.params.locationId,
      );
      res.status(req.params.locationId ? 200 : 201).json({ data });
    } catch (error) {
      sendError(res, error, "saveStoreLocation");
    }
  },
  async deleteStoreLocation(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      await storeService.deleteStoreLocation(orgId, req.params.locationId);
      res.json({ message: "StorePro office location deleted" });
    } catch (error) {
      sendError(res, error, "deleteStoreLocation");
    }
  },
  async listDeliveryConfigurations(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      res.json({
        data: await storeService.getDeliveryConfigurations(orgId),
      });
    } catch (error) {
      sendError(res, error, "listDeliveryConfigurations");
    }
  },
  async saveDeliveryConfiguration(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const data = await storeService.saveDeliveryConfiguration(
        orgId,
        req.body || {},
        req.params.configurationId,
      );
      res.status(req.params.configurationId ? 200 : 201).json({ data });
    } catch (error) {
      sendError(res, error, "saveDeliveryConfiguration");
    }
  },
  async getDeliveryQuote(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      res.json({
        data: await storeService.getDeliveryQuote(orgId, req.body || {}),
      });
    } catch (error) {
      sendError(res, error, "getDeliveryQuote");
    }
  },
  async listCategories(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      res.json({ data: await storeService.getCategories(orgId) });
    } catch (error) {
      sendError(res, error, "listCategories");
    }
  },
  async saveCategory(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const data = await storeService.saveCategory(
        orgId,
        req.body || {},
        req.params.categoryId,
      );
      res.status(req.params.categoryId ? 200 : 201).json({ data });
    } catch (error) {
      sendError(res, error, "saveCategory");
    }
  },
  async deleteCategory(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      await storeService.deleteCategory(orgId, req.params.categoryId);
      res.json({ message: "Category deleted" });
    } catch (error) {
      sendError(res, error, "deleteCategory");
    }
  },
  async applyCategoryPercentageOffer(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const result = await storeService.applyCategoryPercentageOffer(
        orgId,
        req.params.categoryId,
        req.body || {},
        actorId(req),
      );
      res.json({ data: result });
    } catch (error) {
      sendError(res, error, "applyCategoryPercentageOffer");
    }
  },
  async listProducts(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      res.json({
        data: await storeService.getProducts(
          orgId,
          req.query.includeInactive === "true",
        ),
      });
    } catch (error) {
      sendError(res, error, "listProducts");
    }
  },
  async saveProduct(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const data = await storeService.saveProduct(
        orgId,
        req.body || {},
        actorId(req),
        req.params.productId,
      );
      res.status(req.params.productId ? 200 : 201).json({ data });
    } catch (error) {
      sendError(res, error, "saveProduct");
    }
  },
  async deleteProduct(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      await storeService.deleteProduct(orgId, req.params.productId);
      res.json({ message: "Product deleted" });
    } catch (error) {
      sendError(res, error, "deleteProduct");
    }
  },
  async listRequests(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const adminView = req.query.admin === "true";
      const id = employeeId(req);
      if (!id && !adminView) {
        return res.status(400).json({ message: "Employee ID is required" });
      }
      res.json({
        data: await storeService.getRequests(orgId, adminView ? null : id),
      });
    } catch (error) {
      sendError(res, error, "listRequests");
    }
  },
  async requestDetails(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const adminView = req.query.admin === "true";
      if (!adminView && !employeeId(req)) {
        return res.status(400).json({ message: "Employee ID is required" });
      }
      const request = await storeService.getRequest(
        orgId,
        req.params.requestId,
        adminView ? null : employeeId(req),
      );
      if (!request) {
        const error = new Error("Purchase request not found");
        error.status = 404;
        throw error;
      }
      request.items = await storeService.getRequestItems(orgId, request.id);
      res.json({ data: request });
    } catch (error) {
      sendError(res, error, "requestDetails");
    }
  },
  async requestPaymentScreenshot(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const adminView = req.query.admin === "true";
      const id = employeeId(req);
      if (!adminView && !id) {
        return res.status(400).json({ message: "Employee ID is required" });
      }
      const request = await storeService.getRequest(
        orgId,
        req.params.requestId,
        adminView ? null : id,
      );
      if (!request) {
        const error = new Error("Purchase request not found");
        error.status = 404;
        throw error;
      }
      if (
        typeof request.paymentScreenshot !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif)$/i.test(
          request.paymentScreenshot,
        )
      ) {
        const error = new Error("Payment screenshot not found");
        error.status = 404;
        throw error;
      }
      const orgFolder = String(orgId).replace(/[^a-zA-Z0-9_-]/g, "_");
      const filePath = path.join(
        STORE_PAYMENT_PROOF_DIR,
        orgFolder,
        request.paymentScreenshot,
      );
      try {
        await fs.promises.access(filePath);
      } catch (error) {
        if (error.code === "ENOENT") {
          const missingError = new Error("Payment screenshot not found");
          missingError.status = 404;
          throw missingError;
        }
        throw error;
      }
      return res.sendFile(filePath);
    } catch (error) {
      sendError(res, error, "requestPaymentScreenshot");
    }
  },
  async createRequest(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      const data = { ...(req.body || {}) };
      if (typeof data.items === "string") {
        try {
          data.items = JSON.parse(data.items);
        } catch {
          const error = new Error("Purchase request items must be valid JSON");
          error.status = 400;
          throw error;
        }
      }
      data.paymentScreenshot = req.file?.filename || null;
      const result = await storeService.createRequest(
        orgId,
        employeeId(req),
        data,
      );
      res.status(201).json({ data: result, message: "Purchase request submitted" });
    } catch (error) {
      if (req.file?.path) {
        try {
          await fs.promises.unlink(req.file.path);
        } catch (cleanupError) {
          if (cleanupError.code !== "ENOENT") {
            console.error("[store][createRequest] failed to remove uploaded payment screenshot", {
              path: req.file.path,
              message: cleanupError.message,
            });
          }
        }
      }
      sendError(res, error, "createRequest");
    }
  },
  async updateRequestStatus(req, res) {
    try {
      const orgId = requireOrganizationId(req, res);
      if (!orgId) return;
      await storeService.updateRequestStatus(
        orgId,
        req.params.requestId,
        req.body?.status,
        actorId(req),
        req.body?.remarks,
        req.body?.deliveryEstimateDays,
        req.body?.deliveryProvider,
        req.body?.deliveryTrackingReference,
        req.body?.deliveryTrackingUrl,
        req.body?.deliveryNote,
      );
      res.json({ message: "Purchase request updated" });
    } catch (error) {
      sendError(res, error, "updateRequestStatus");
    }
  },
};

module.exports = handlers;