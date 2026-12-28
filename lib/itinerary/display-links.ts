import { canonicalPublicHttpsUrl } from "@/lib/ai/source-url";

export type DisplayLink = {
  href: string;
};

export type DisplayLinkParse = {
  text: string;
  links: DisplayLink[];
};

const bareHttpsPattern = /https:\/\/[^\s<>"']+/g;
const parentheticalHostPattern = /\(\s*((?:www\.)?[a-z0-9.-]+\.[a-z]{2,})\s*\)/gi;

export function parseDisplayLinks(
  value: string,
  knownHrefs: readonly string[] = [],
): DisplayLinkParse {
  const links: DisplayLink[] = [];
  const seen = new Set<string>();

  const remember = (raw: string) => {
    const href = canonicalPublicHttpsUrl(stripTrailingPunctuation(raw));
    if (!href) {
      return null;
    }
    if (!seen.has(href)) {
      seen.add(href);
      links.push({ href });
    }
    return href;
  };

  let text = replaceMarkdownLinks(value, remember);

  text = text.replace(bareHttpsPattern, (url, offset: number, source: string) => {
    if (isInsideHtmlTag(source, offset)) {
      return url;
    }
    const href = remember(url);
    return href ? "" : url;
  });

  const hosts = listedHosts([...knownHrefs, ...links.map((link) => link.href)]);
  text = text.replace(parentheticalHostPattern, (full, host: string) => {
    return hosts.has(normalizeHost(host)) ? "" : full;
  });

  return {
    text: tidyText(text),
    links,
  };
}

export function uniqueDisplayLinks(hrefs: readonly (string | null | undefined)[]) {
  const links: DisplayLink[] = [];
  const seen = new Set<string>();

  for (const value of hrefs) {
    const href = safeDisplayHref(value);
    if (!href || seen.has(href)) {
      continue;
    }
    seen.add(href);
    links.push({ href });
  }

  return links;
}

function replaceMarkdownLinks(value: string, remember: (raw: string) => string | null) {
  let result = "";
  let index = 0;

  while (index < value.length) {
    const start = value.indexOf("[", index);
    if (start === -1) {
      result += value.slice(index);
      break;
    }

    result += value.slice(index, start);
    const labelEnd = value.indexOf("]", start + 1);
    if (labelEnd === -1 || value[labelEnd + 1] !== "(") {
      result += value[start];
      index = start + 1;
      continue;
    }

    const urlEnd = findMarkdownUrlEnd(value, labelEnd + 2);
    if (urlEnd === -1) {
      result += value.slice(start);
      break;
    }

    remember(value.slice(labelEnd + 2, urlEnd));
    result += value.slice(start + 1, labelEnd).trim();
    index = urlEnd + 1;
  }

  return result;
}

function findMarkdownUrlEnd(value: string, start: number) {
  let depth = 1;

  for (let index = start; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    } else if (char === " " || char === "\n") {
      return -1;
    }
  }

  return -1;
}

export function safeDisplayHref(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  return canonicalPublicHttpsUrl(value);
}

function listedHosts(hrefs: readonly string[]) {
  const hosts = new Set<string>();
  for (const href of hrefs) {
    const canonical = canonicalPublicHttpsUrl(href);
    if (!canonical) {
      continue;
    }
    hosts.add(normalizeHost(new URL(canonical).hostname));
  }
  return hosts;
}

function normalizeHost(value: string) {
  return value.trim().toLowerCase().replace(/^www\./, "");
}

function stripTrailingPunctuation(value: string) {
  return value.replace(/[.,;:!?]+$/g, "");
}

function isInsideHtmlTag(source: string, offset: number) {
  const before = source.lastIndexOf("<", offset);
  const after = source.indexOf(">", offset);
  return before !== -1 && after !== -1 && before < offset && offset < after;
}

function tidyText(value: string) {
  return value
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
