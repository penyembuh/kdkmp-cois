export interface AddressCheckResult {
  enabled: boolean;
  allowedKeywords: string[];
  isMatch: boolean;
  matchedKeyword: string | null;
}

export function parseAllowedAddresses(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkAddressEligibility(
  alamat: string,
  enabled: boolean,
  allowedAddressesRaw?: string
): AddressCheckResult {
  const allowedKeywords = parseAllowedAddresses(allowedAddressesRaw);

  if (!enabled || allowedKeywords.length === 0) {
    return {
      enabled: false,
      allowedKeywords,
      isMatch: true,
      matchedKeyword: null,
    };
  }

  const normAlamat = normalizeForMatch(alamat || '');
  if (!normAlamat) {
    return {
      enabled: true,
      allowedKeywords,
      isMatch: false,
      matchedKeyword: null,
    };
  }

  for (const kw of allowedKeywords) {
    const normKw = normalizeForMatch(kw);
    if (normKw && normAlamat.includes(normKw)) {
      return {
        enabled: true,
        allowedKeywords,
        isMatch: true,
        matchedKeyword: kw,
      };
    }
  }

  return {
    enabled: true,
    allowedKeywords,
    isMatch: false,
    matchedKeyword: null,
  };
}
