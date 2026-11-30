function mailAccessBlockReason(account) {
  if (!account || account.status !== "Active" || Number(account.mail_enabled) !== 1 || !account.mailbox_email) {
    return "mail_access_disabled";
  }
  if (Number(account.mailbox_email_verified) !== 1) return "mailbox_verification_required";
  return null;
}

module.exports = { mailAccessBlockReason };
