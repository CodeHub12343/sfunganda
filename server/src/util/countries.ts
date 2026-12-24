// =============================================================================
// Turns a typed country name into one standard country, with a point roughly in
// its middle for the public map. The point is always the country's, never a
// home's, so the map cannot give away where children live.
// =============================================================================

const CENTRES =
  "AF33,66 AL41,20 DZ28,3 AD42.5,1.5 AO-12,18 AG17,-61.8 AR-34,-64 AM40,45 AU-25,134 AT47.5,14.5 AZ40.3,47.5 " +
  "BS24,-76 BH26,50.5 BD24,90 BB13.2,-59.5 BY53.5,28 BE50.8,4.5 BZ17.2,-88.7 BJ9.5,2.3 BT27.5,90.5 BO-17,-65 " +
  "BA44,18 BW-22,24 BR-10,-53 BN4.5,114.7 BG42.8,25.5 BF12.5,-1.7 BI-3.4,29.9 KH12.7,105 CM5.5,12.5 CA58,-103 " +
  "CV15.1,-23.7 CF6.7,20.8 TD15.4,18.7 CL-33,-71 CN35,103 CO4,-73 KM-11.9,43.4 CG-0.8,15.2 CD-3,23.5 CR10,-84 " +
  "CI7.6,-5.6 HR45.2,16 CU22,-79 CY35,33 CZ49.8,15.5 DK56,9.5 DJ11.7,42.6 DM15.4,-61.4 DO19,-70.5 EC-1.5,-78.5 " +
  "EG26.5,30 SV13.7,-88.9 GQ1.7,10.4 ER15.4,38.8 EE58.7,25.5 SZ-26.5,31.5 ET9,39.6 FJ-17.8,178 FI63,26 FR46.6,2.4 " +
  "GA-0.7,11.7 GM13.4,-15.4 GE42,43.5 DE51,10.3 GH7.9,-1.1 GR39,22 GD12.1,-61.7 GT15.6,-90.3 GN10.5,-10.9 " +
  "GW12,-15 GY5,-59 HT19,-72.5 HN14.8,-86.5 HU47.1,19.4 IS65,-18.5 IN22,79 ID-2.5,118 IR32.5,54 IQ33,43.7 " +
  "IE53.2,-8 IL31.4,35 IT42.8,12.6 JM18.1,-77.3 JP36.5,138 JO31.2,36.5 KZ48,67 KE0.3,37.9 KI1.4,173 KP40.2,127.2 " +
  "KR36.4,127.9 KW29.3,47.6 KG41.4,74.6 LA18.5,103.8 LV56.9,24.9 LB33.9,35.8 LS-29.6,28.2 LR6.5,-9.3 LY27,17.5 " +
  "LI47.2,9.5 LT55.3,23.9 LU49.8,6.1 MG-19.4,46.7 MW-13.4,34.2 MY4,109.5 MV3.2,73.2 ML17.5,-3.5 MT35.9,14.4 " +
  "MH7.1,171.2 MR20.3,-10.4 MU-20.3,57.6 MX23.5,-102 FM6.9,158.2 MD47.2,28.5 MC43.7,7.4 MN46.8,103 ME42.8,19.2 " +
  "MA31.8,-7 MZ-17.5,35.5 MM21,96.5 NA-22,17 NR-0.5,166.9 NP28.2,84 NL52.2,5.4 NZ-41.5,173 NI12.9,-85.1 NE17.4,9.4 " +
  "NG9.5,8 MK41.6,21.7 NO62,9.5 OM20.6,56.1 PK30,69.5 PW7.5,134.6 PS31.9,35.2 PA8.5,-80.1 PG-6.5,144.5 PY-23.3,-58.4 " +
  "PE-9.5,-75 PH12.5,122.5 PL52,19.3 PT39.6,-8 QA25.3,51.2 RO45.9,25 RU61,97 RW-2,29.9 KN17.3,-62.7 LC13.9,-61 " +
  "VC13.2,-61.2 WS-13.7,-172.2 SM43.9,12.5 ST0.4,6.7 SA24,45 SN14.4,-14.5 RS44.2,20.8 SC-4.7,55.5 SL8.5,-11.8 " +
  "SG1.35,103.8 SK48.7,19.5 SI46.1,14.8 SB-9.2,160 SO5.5,46 ZA-29,25 SS7.3,30.2 ES40.2,-3.6 LK7.6,80.7 SD16,30 " +
  "SR4.1,-55.9 SE62,16 CH46.8,8.2 SY35,38.5 TW23.7,121 TJ38.5,71 TZ-6.3,34.8 TH15.5,101 TL-8.8,125.8 TG8.5,1 " +
  "TO-20.4,-174.8 TT10.4,-61.3 TN34.1,9.6 TR39.1,35.2 TM39.1,59.4 TV-8,178.5 UG1.3,32.4 UA49,31.4 AE23.9,54.3 " +
  "GB54,-2.5 US39.5,-98.5 UY-32.8,-56 UZ41.8,63.1 VU-16.2,167.7 VA41.9,12.45 VE7.1,-66 VN16,107.8 YE15.9,47.6 " +
  "ZM-13.5,27.8 ZW-19,29.8 XK42.6,20.9 HK22.4,114.1 PR18.2,-66.4";

export type Country = { code: string; name: string; lat: number; lng: number };

const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bst\b\.?/g, "saint")
    .replace(/[^a-z ]/g, " ")
    .replace(/^\s*the\b/, "")
    .replace(/\s+/g, " ")
    .trim();

const names = new Intl.DisplayNames(["en"], { type: "region" });
const byCode = new Map<string, Country>();
const byName = new Map<string, Country>();
for (const [, code, lat, lng] of CENTRES.matchAll(/([A-Z]{2})(-?[\d.]+),(-?[\d.]+)/g)) {
  const c = { code: code!, name: names.of(code!) ?? code!, lat: Number(lat), lng: Number(lng) };
  byCode.set(c.code, c);
  byName.set(key(c.name), c);
}
const ALIASES: Record<string, string> = {
  CD: "democratic republic of the congo,democratic republic of congo,dr congo,drc,congo kinshasa,zaire",
  CG: "congo,republic of the congo,republic of congo,congo brazzaville",
  CI: "ivory coast,cote d ivoire", CV: "cape verde", SZ: "swaziland,eswatini", CZ: "czech republic,czechia",
  GB: "uk,u k,great britain,britain,england,scotland,wales,northern ireland,united kingdom",
  US: "usa,u s a,us,u s,america,united states of america,united states", AE: "uae,u a e",
  TZ: "united republic of tanzania", MM: "burma,myanmar", TR: "turkey,turkiye", KR: "korea,republic of korea",
  KP: "dprk", PS: "palestine", TL: "east timor", MK: "macedonia", HK: "hong kong", RU: "russian federation",
  VN: "viet nam", LA: "lao pdr", SY: "syrian arab republic", GM: "gambia", BS: "bahamas",
  UG: "republic of uganda", KE: "republic of kenya", ZA: "rsa,republic of south africa", RW: "republic of rwanda",
  NG: "federal republic of nigeria", SS: "republic of south sudan",
};
for (const [code, list] of Object.entries(ALIASES)) {
  for (const n of list.split(",")) byName.set(n, byCode.get(code)!);
}

/** Null when the text is not a country we recognise. */
export function findCountry(text: string): Country | null {
  const t = text.trim();
  return byName.get(key(t)) ?? (/^[A-Za-z]{2}$/.test(t) ? byCode.get(t.toUpperCase()) ?? null : null);
}
