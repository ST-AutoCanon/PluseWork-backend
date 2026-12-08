const path = require("path");

const STORE_UPLOAD_DIR =
  process.env.STORE_UPLOAD_DIR || path.resolve(__dirname, "../../../storeuploads");
const STORE_PAYMENT_PROOF_DIR =
  process.env.STORE_PAYMENT_PROOF_DIR ||
  path.resolve(__dirname, "../../../storepaymentproofs");

module.exports = { STORE_UPLOAD_DIR, STORE_PAYMENT_PROOF_DIR };
