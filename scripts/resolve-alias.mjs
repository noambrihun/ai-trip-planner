import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("..", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (!specifier.startsWith("@/")) {
    return nextResolve(specifier, context);
  }

  const base = join(filePath(root), specifier.slice(2));
  const file = [".ts", ".tsx", ".js", ".mjs"].map((extension) => `${base}${extension}`).find((candidate) => existsSync(candidate));
  if (!file) {
    return nextResolve(specifier, context);
  }

  return nextResolve(pathToFileURL(file).href, context);
}

function filePath(url) {
  return url.pathname.replace(/^\/([A-Za-z]:)/, "$1");
}
