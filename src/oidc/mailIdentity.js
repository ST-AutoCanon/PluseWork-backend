function mailSubject(orgId, employeeUuid) {
  return `${String(orgId)}:${String(employeeUuid).toLowerCase()}`;
}

function isValidMailboxAddress(value) {
  return typeof value === "string" && /^\S+@\S+\.\S+$/.test(value.trim());
}

module.exports = { mailSubject, isValidMailboxAddress };
