import { parseDisplayLinks, safeDisplayHref } from "../lib/itinerary/display-links.ts";

const markdown = parseDisplayLinks("ביקור במוזיאון ([אתר רשמי](https://example.com/museum))");
const bare = parseDisplayLinks("פרטים בכתובת https://example.com/tickets?utm_source=openai");
const unsafeJs = parseDisplayLinks("[לא בטוח](javascript:alert(1))");
const unsafeHttp = parseDisplayLinks("[לא מאובטח](http://example.com)");
const html = parseDisplayLinks('<a href="https://example.com">קישור</a>');
const plain = parseDisplayLinks("התחלה רגועה באולם המרכזי, בלי למהר בין התצוגות.");
const multiple = parseDisplayLinks(
  "קודם [מוזיאון](https://example.com/museum) ואחר כך https://example.com/cafe",
);
const broken = parseDisplayLinks("[תווית](https://");
const parenUrl = parseDisplayLinks("[ערך](https://example.com/wiki/Foo_(bar))");
const credentials = parseDisplayLinks("[סודי](https://user:pass@example.com/private)");
const duplicate = parseDisplayLinks(
  "[מוזיאון](https://example.com/museum) וגם https://example.com/museum/",
);
const parentheticalHost = parseDisplayLinks(
  "פרטים באתר הרשמי (parisjetaime.com)",
  ["https://www.parisjetaime.com/eng/culture/tuileries-garden-p513"],
);
const unmatchedHost = parseDisplayLinks("פרטים באתר הרשמי (parisjetaime.com)");
const inventedHost = parseDisplayLinks("parisjetaime.com");

const report = {
  markdown:
    markdown.text === "ביקור במוזיאון (אתר רשמי)" &&
    markdown.links.length === 1 &&
    markdown.links[0]?.href === "https://example.com/museum" &&
    !markdown.text.includes("]("),
  bareUrl:
    bare.text === "פרטים בכתובת" &&
    bare.links.length === 1 &&
    bare.links[0]?.href === "https://example.com/tickets" &&
    !bare.text.includes("https://"),
  unsafeJs:
    unsafeJs.text === "לא בטוח" &&
    unsafeJs.links.length === 0 &&
    !unsafeJs.text.includes("javascript:"),
  unsafeHttp: unsafeHttp.text === "לא מאובטח" && unsafeHttp.links.length === 0,
  htmlKeptAsText:
    html.text === '<a href="https://example.com">קישור</a>' &&
    html.links.length === 0,
  plainText: plain.text === "התחלה רגועה באולם המרכזי, בלי למהר בין התצוגות." && plain.links.length === 0,
  multipleLinks:
    multiple.text.includes("מוזיאון") &&
    multiple.links.length === 2 &&
    multiple.links[0]?.href === "https://example.com/museum" &&
    multiple.links[1]?.href === "https://example.com/cafe",
  brokenMarkdown: broken.links.length === 0 && broken.text.includes("[תווית]"),
  parenthesesUrl:
    parenUrl.text === "ערך" &&
    parenUrl.links.length === 1 &&
    parenUrl.links[0]?.href === "https://example.com/wiki/Foo_(bar)",
  credentialsBlocked: credentials.links.length === 0 && credentials.text === "סודי",
  duplicateCanonical:
    duplicate.links.length === 1 && duplicate.links[0]?.href === "https://example.com/museum",
  parentheticalHostRemoved:
    parentheticalHost.text === "פרטים באתר הרשמי" &&
    parentheticalHost.links.length === 0 &&
    !parentheticalHost.text.includes("parisjetaime.com"),
  unmatchedHostKept:
    unmatchedHost.text === "פרטים באתר הרשמי (parisjetaime.com)" && unmatchedHost.links.length === 0,
  domainNotInvented: inventedHost.links.length === 0 && inventedHost.text === "parisjetaime.com",
  safeHref: safeDisplayHref("https://example.com/museum") === "https://example.com/museum",
  unsafeHref: safeDisplayHref("javascript:alert(1)") === null,
};

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}
