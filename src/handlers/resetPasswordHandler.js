const bcrypt = require("bcrypt");
const { resetEmployeePassword } = require("../services/resetPasswordService");
const ErrorHandler = require("../utils/errorHandler");

exports.resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body;

    if (
      typeof resetToken !== "string" ||
      !resetToken ||
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(
            400,
            "A reset token and a password between 8 and 128 characters are required.",
          ),
        );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    if (!(await bcrypt.compare(newPassword, hashedPassword)))
      throw new Error("Password hash verification failed.");
    const result = await resetEmployeePassword(resetToken, hashedPassword);
    if (!result)
      return res
        .status(400)
        .json(
          ErrorHandler.generateErrorResponse(
            400,
            "Invalid, expired, or already used token.",
          ),
        );

    return res
      .status(200)
      .json(
        ErrorHandler.generateSuccessResponse(
          200,
          "Password reset successful. You can now log in.",
        ),
      );
  } catch (error) {
    console.error("Error resetting password:", error?.code || "RESET_FAILED");

    return res
      .status(500)
      .json(
        ErrorHandler.generateErrorResponse(
          500,
          "Password reset could not be completed. Request a new reset link or contact your administrator.",
        ),
      );
  }
};
