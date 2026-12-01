/** The bare company domain from a typed domain or pasted URL, or null. */
export function toDomain(input: string) {
  const text = input.trim().toLowerCase();
  try {
    const host = new URL(text.includes("://") ? text : `https://${text}`).hostname
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    // The last label must start with a letter, which also rules out IP addresses.
    const valid = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]+$/.test(host);
    return valid && host.length <= 253 ? host : null;
  } catch {
    return null;
  }
}
