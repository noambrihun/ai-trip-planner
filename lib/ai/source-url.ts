export function canonicalPublicHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username.length > 0 || url.password.length > 0) {
      return null;
    }

    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    for (const key of [...url.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_")) {
        url.searchParams.delete(key);
      }
    }
    if ([...url.searchParams.keys()].length === 0) {
      url.search = "";
    }
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.slice(0, -1);
    }

    return url.toString();
  } catch {
    return null;
  }
}

export function listedCanonicalSourceUrl(
  value: string,
  sourceUrls: Iterable<string>,
): string | null {
  const canonical = canonicalPublicHttpsUrl(value);
  if (!canonical) {
    return null;
  }

  for (const listed of sourceUrls) {
    if (canonicalPublicHttpsUrl(listed) === canonical) {
      return canonical;
    }
  }

  return null;
}
