/**
 * Shared phone number formatting utilities for Saudi / international numbers
 * used across Forms and Students modules.
 */

export function formatSaudiPhoneForWA(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  // Remove spaces, dashes, parentheses, and '+' symbol
  let cleaned = String(rawPhone).replace(/[\s\-()+]/g, "");
  if (!cleaned) return null;
  // Strip leading '00' international prefix
  if (cleaned.startsWith("00")) {
    cleaned = cleaned.slice(2);
  }
  // Local Saudi mobile starting with '05' -> '9665...'
  if (cleaned.startsWith("05")) {
    cleaned = "9665" + cleaned.slice(2);
  } else if (cleaned.length === 9 && cleaned.startsWith("5")) {
    // 9-digit local Saudi mobile starting with '5' -> '9665...'
    cleaned = "966" + cleaned;
  }
  // Ensure purely numeric and valid phone length
  if (!/^\d{8,15}$/.test(cleaned)) return null;
  return cleaned;
}

export function buildWhatsAppUrl(
  rawPhone?: string | null,
  message?: string
): string | null {
  const waPhone = formatSaudiPhoneForWA(rawPhone);
  if (!waPhone) return null;
  if (message && message.trim().length > 0) {
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${waPhone}`;
}

export function buildTelUrl(rawPhone?: string | null): string | null {
  const waPhone = formatSaudiPhoneForWA(rawPhone);
  if (!waPhone) return null;
  return `tel:+${waPhone}`;
}
