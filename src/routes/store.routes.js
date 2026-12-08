const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { randomUUID } = require("crypto");
const store = require("../handlers/store.handler");
const {
  STORE_UPLOAD_DIR,
  STORE_PAYMENT_PROOF_DIR,
} = require("../constants/storeUploadDirectory");

const router = express.Router();
const allowedImageTypes = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
]);

function getSessionOrgId(req) {
  const user = req.session?.user || {};
  return user.orgId || user.org_id || user.organization_id || req.session?.commonUser?.orgId;
}

function safeOrgFolder(orgId) {
  return String(orgId).replace(/[^a-zA-Z0-9_-]/g, "_");
}

function requireAdmin(req, res, next) {
  const role = String(req.session?.user?.role || "").toLowerCase();
  if (["admin", "superadmin", "ceo", "hr"].includes(role)) return next();
  return res.status(403).json({ message: "Administrator access is required" });
}

function requireOrganization(req, res, next) {
  if (!getSessionOrgId(req)) {
    return res.status(400).json({ message: "Organization ID is required for StorePro" });
  }
  return next();
}

function getImageFileName(req, file, callback) {
  callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
}

function createImageStorage(directory) {
  return multer.diskStorage({
    destination(req, file, callback) {
      const orgDir = path.join(directory, safeOrgFolder(getSessionOrgId(req)));
      try {
        fs.mkdirSync(orgDir, { recursive: true });
        callback(null, orgDir);
      } catch (error) {
        callback(error);
      }
    },
    filename: getImageFileName,
  });
}

const productImageUpload = multer({
  storage: createImageStorage(STORE_UPLOAD_DIR),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowedImageTypes.get(extension) === file.mimetype) {
      return callback(null, true);
    }
    const error = new Error("Upload JPG, PNG, WEBP, or GIF product images");
    error.status = 400;
    return callback(error);
  },
});

const paymentScreenshotUpload = multer({
  storage: createImageStorage(STORE_PAYMENT_PROOF_DIR),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowedImageTypes.get(extension) === file.mimetype) {
      return callback(null, true);
    }
    const error = new Error("Upload a JPG, PNG, WEBP, or GIF payment screenshot");
    error.status = 400;
    return callback(error);
  },
});

router.get(
  "/store/locations",
  (req, res, next) => {
    if (req.query.includeInactive === "true") return requireAdmin(req, res, next);
    return next();
  },
  store.listStoreLocations,
);
router.post("/store/locations", requireAdmin, store.saveStoreLocation);
router.put("/store/locations/:locationId", requireAdmin, store.saveStoreLocation);
router.delete("/store/locations/:locationId", requireAdmin, store.deleteStoreLocation);

router.get("/store/delivery-configurations", requireOrganization, store.listDeliveryConfigurations);
router.post(
  "/store/delivery-configurations",
  requireAdmin,
  requireOrganization,
  store.saveDeliveryConfiguration,
);
router.put(
  "/store/delivery-configurations/:configurationId",
  requireAdmin,
  requireOrganization,
  store.saveDeliveryConfiguration,
);
router.post(
  "/store/delivery-quote",
  requireOrganization,
  store.getDeliveryQuote,
);

router.get("/store/categories", store.listCategories);
router.post("/store/categories", requireAdmin, store.saveCategory);
router.put("/store/categories/:categoryId", requireAdmin, store.saveCategory);
router.put(
  "/store/categories/:categoryId/percentage-offer",
  requireAdmin,
  store.applyCategoryPercentageOffer,
);
router.delete("/store/categories/:categoryId", requireAdmin, store.deleteCategory);

router.get(
  "/store/products",
  (req, res, next) => {
    if (req.query.includeInactive === "true") return requireAdmin(req, res, next);
    return next();
  },
  store.listProducts,
);
router.post(
  "/store/products/upload-images",
  requireAdmin,
  requireOrganization,
  (req, res, next) => {
    productImageUpload.fields([
      { name: "images", maxCount: 5 },
      { name: "paymentScannerImage", maxCount: 1 },
    ])(req, res, (error) => {
      if (!error) return next();
      return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : error.status || 400)
        .json({ message: error.message || "Product image upload failed" });
    });
  },
  (req, res) => {
    const orgFolder = safeOrgFolder(getSessionOrgId(req));
    const images = (req.files?.images || []).map(
      (file) => `/store-images/${orgFolder}/${file.filename}`,
    );
    const paymentScannerImage = req.files?.paymentScannerImage?.[0]
      ? `/store-images/${orgFolder}/${req.files.paymentScannerImage[0].filename}`
      : null;
    if (!images.length && !paymentScannerImage) {
      return res.status(400).json({ message: "Select at least one image to upload" });
    }
    return res.status(201).json({ data: { images, paymentScannerImage } });
  },
);
router.post("/store/products", requireAdmin, store.saveProduct);
router.put("/store/products/:productId", requireAdmin, store.saveProduct);
router.delete("/store/products/:productId", requireAdmin, store.deleteProduct);

router.get(
  "/store/requests",
  (req, res, next) => {
    if (req.query.admin === "true") return requireAdmin(req, res, next);
    return next();
  },
  store.listRequests,
);
router.get(
  "/store/requests/:requestId/payment-screenshot",
  (req, res, next) => {
    if (req.query.admin === "true") return requireAdmin(req, res, next);
    return next();
  },
  store.requestPaymentScreenshot,
);
router.get(
  "/store/requests/:requestId",
  (req, res, next) => {
    if (req.query.admin === "true") return requireAdmin(req, res, next);
    return next();
  },
  store.requestDetails,
);
router.post(
  "/store/requests",
  requireOrganization,
  (req, res, next) => {
    paymentScreenshotUpload.single("paymentScreenshot")(req, res, (error) => {
      if (!error) return next();
      return res
        .status(error.code === "LIMIT_FILE_SIZE" ? 413 : error.status || 400)
        .json({ message: error.message || "Payment screenshot upload failed" });
    });
  },
  store.createRequest,
);
router.patch(
  "/store/requests/:requestId/status",
  requireAdmin,
  store.updateRequestStatus,
);

module.exports = router;