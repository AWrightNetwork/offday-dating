// The access token from an "Authorization: Bearer <token>" header, or null. No imports, so it unit-tests under Node.
export function bearerToken(header: string | null | undefined): string | null {
  const m = header?.match(/^Bearer\s+([A-Za-z0-9._~+/=-]+)$/);
  return m ? m[1] : null;
}
