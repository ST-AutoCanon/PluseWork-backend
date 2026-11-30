const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORMATS = new Set(["first.last", "firstlast", "employeeId"]);

function normalizeLocalPart(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".");
}

function localBase(employee, format) {
  if (!FORMATS.has(format)) throw new Error("Unsupported email format");
  const first = normalizeLocalPart(employee.first_name);
  const last = normalizeLocalPart(employee.last_name);
  const employeeId = normalizeLocalPart(employee.employee_id);
  if (format === "employeeId") return employeeId;
  if (format === "firstlast") return `${first}${last}` || employeeId;
  return [first, last].filter(Boolean).join(".") || employeeId;
}

function isValidMailboxAddress(email) {
  const value = String(email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(value) || value.length > 254) return false;
  const [local, domain] = value.split("@");
  return Boolean(
    local.length <= 64 &&
      /^[a-z0-9]+(?:[._+-][a-z0-9]+)*$/.test(local) &&
      domain.length <= 253 &&
      domain.split(".").every((label) =>
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
      ),
  );
}

function generateMailboxAddress(employee, format, domain, occupied = new Set()) {
  const normalizedDomain = String(domain || "").trim().toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(normalizedDomain)) {
    throw new Error("Invalid configured mail domain");
  }
  const base = localBase(employee, format).slice(0, 64).replace(/[._+-]+$/g, "");
  if (!base) throw new Error("Employee has no usable email identity");

  const existing = new Set([...occupied].map((email) => String(email).toLowerCase()));
  for (let suffix = 1; suffix < 100000; suffix += 1) {
    const suffixText = suffix === 1 ? "" : String(suffix);
    const local = `${base.slice(0, 64 - suffixText.length)}${suffixText}`;
    const email = `${local}@${normalizedDomain}`;
    if (!isValidMailboxAddress(email)) continue;
    if (!existing.has(email)) return { email, collisionCount: suffix - 1 };
  }
  throw new Error("Could not generate a unique mailbox address");
}

module.exports = { FORMATS, normalizeLocalPart, isValidMailboxAddress, generateMailboxAddress };
