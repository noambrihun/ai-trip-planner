export const site = {
  name: "AI Trip Planner",
  tagline: "מתכנן טיולים",
  description:
    "מתכנן טיולים בעברית: מסלול יומי לפי יעד, תאריכים, תקציב ומספר מטיילים. הערכות עלות מסומנות בנפרד, ומחיר הטיסה נבדק באתר ההזמנות.",
  priceDisclaimer:
    "הערכת AI מתייחסת לשהייה ולפעילויות. מחיר טיסה מופיע באתר ההזמנות שאליו עוברים מהאתר.",
};

export const mainNav = [
  { href: "#how-it-works", label: "איך זה עובד" },
  { href: "#flights", label: "טיסות" },
  { href: "#fit", label: "למי זה מתאים" },
] as const;

export const footerNav = [
  { href: "#how-it-works", label: "איך זה עובד" },
  { href: "#sample", label: "מסלול לדוגמה" },
  { href: "#flights", label: "טיסות" },
  { href: "#fit", label: "למי זה מתאים" },
] as const;

export const sampleHref = "#sample";
