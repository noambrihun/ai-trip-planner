import { readRoutesSettings } from "../lib/google-maps/routes-settings.ts";

const previous = {
  enabled: process.env.GOOGLE_ROUTES_ENABLED,
  key: process.env.GOOGLE_MAPS_SERVER_API_KEY,
  month: process.env.GOOGLE_ROUTES_SITE_MONTH,
  userDay: process.env.GOOGLE_ROUTES_USER_DAY,
  warn: process.env.GOOGLE_ROUTES_ALERT_WARN_PERCENT,
  critical: process.env.GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT,
};

process.env.GOOGLE_MAPS_SERVER_API_KEY = "test-server-key-not-real-0001";
delete process.env.GOOGLE_ROUTES_ENABLED;
delete process.env.GOOGLE_ROUTES_SITE_MONTH;
delete process.env.GOOGLE_ROUTES_USER_DAY;
delete process.env.GOOGLE_ROUTES_ALERT_WARN_PERCENT;
delete process.env.GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT;

const defaults = readRoutesSettings();
process.env.GOOGLE_ROUTES_SITE_MONTH = "nope";
const invalid = readRoutesSettings();
process.env.GOOGLE_ROUTES_SITE_MONTH = "10000";
process.env.GOOGLE_ROUTES_ENABLED = "false";
const disabled = readRoutesSettings();
process.env.GOOGLE_ROUTES_ENABLED = "true";
process.env.GOOGLE_ROUTES_USER_DAY = "25";
const dailyEnabled = readRoutesSettings();

const report = {
  defaultsOk:
    defaults.ok &&
    defaults.settings.computeRoutesPerSiteMonth === 10_000 &&
    defaults.settings.userDay === null &&
    defaults.settings.tripDay === null &&
    defaults.settings.ipDay === null &&
    defaults.settings.ratePerUser >= 84 &&
    defaults.settings.alertWarnPercent === 80 &&
    defaults.settings.alertCriticalPercent === 95 &&
    defaults.settings.inflightTtlMs >=
      defaults.settings.requestTimeoutMs * (defaults.settings.maxRetries + 1) * 3 + 5_000,
  invalidRejected: !invalid.ok,
  disabled: disabled.ok && disabled.settings.enabled === false,
  dailyOptional: dailyEnabled.ok && dailyEnabled.settings.userDay === 25,
};

restore("GOOGLE_ROUTES_ENABLED", previous.enabled);
restore("GOOGLE_MAPS_SERVER_API_KEY", previous.key);
restore("GOOGLE_ROUTES_SITE_MONTH", previous.month);
restore("GOOGLE_ROUTES_USER_DAY", previous.userDay);
restore("GOOGLE_ROUTES_ALERT_WARN_PERCENT", previous.warn);
restore("GOOGLE_ROUTES_ALERT_CRITICAL_PERCENT", previous.critical);

console.log(JSON.stringify(report));
if (Object.values(report).some((value) => value !== true)) {
  process.exitCode = 1;
}

function restore(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
