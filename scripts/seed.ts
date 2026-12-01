/**
 * Development seed — FICTIONAL DATA ONLY.
 *  - Phone numbers use the reserved-looking range +252 00 555 01xx, which is not allocated to any operator.
 *  - Names are invented; e-mail domains use .example (RFC 2606).
 *  - Refuses to run when NODE_ENV=production.
 * Run: npm run db:seed
 */
import { Client } from "pg";
import { hash } from "@node-rs/argon2";
import { createCipheriv, randomBytes } from "node:crypto";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed demo data in production.");
  process.exit(1);
}

export const DEMO_PASSWORD = "Demo#2026-slss!";
// Shared dev-only TOTP secret so local testers and e2e tests can produce codes. NEVER used outside development.
export const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

const key = Buffer.from(process.env.DATA_ENCRYPTION_KEY ?? "", "base64");
const keyId = process.env.DATA_ENCRYPTION_KEY_ID ?? "k1";
if (key.length !== 32) throw new Error("DATA_ENCRYPTION_KEY missing");
function enc(text: string, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return ["v1", keyId, iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

const USERS = [
  { staffId: "JSL-CY-0412", name: "Hodan Warsame (demo)", roles: ["investigator", "vault_investigator"] },
  { staffId: "JSL-CY-0388", name: "Abdirahman Yusuf (demo)", roles: ["investigator"] },
  { staffId: "JSL-SP-0107", name: "Amina Farah (demo)", roles: ["supervisor"] },
  { staffId: "JSL-SP-0150", name: "Mohamed Elmi (demo)", roles: ["supervisor"] },
  { staffId: "ANL-0201", name: "Khadar Ismail (demo)", roles: ["analyst"] },
  { staffId: "ADM-0001", name: "Sahra Nur (demo)", roles: ["admin"] },
  { staffId: "OVS-AU-0009", name: "Ifrah Jama (demo)", roles: ["auditor"] },
];

const N = (x: number) => `+25200555${String(x).padStart(4, "0")}`;

const REPORTS: {
  cat: string | null;
  desc: string;
  amount?: number;
  pay: string;
  phones: number[];
  accounts?: [string, number][];
  days: number;
  contact?: string;
}[] = [
  {
    cat: "T05",
    desc: "Received an SMS saying $50 was sent to me by mistake. A man called and asked me to send it back to his ZAAD. My balance never changed. I sent $50.",
    amount: 50,
    pay: "zaad",
    phones: [101],
    accounts: [["zaad", 101]],
    days: 2,
    contact: "+252005550901",
  },
  {
    cat: "T05",
    desc: "Caller said he sent money by mistake to my number and asked me to return it to ZAAD. I checked and no money arrived. Sent him $30 before I realised.",
    amount: 30,
    pay: "zaad",
    phones: [101],
    accounts: [["zaad", 101]],
    days: 3,
  },
  {
    cat: "T04",
    desc: "A buyer showed me an SMS that said $350 received for a phone. The SMS came from an ordinary number, not the official one. I gave the phone and no money arrived.",
    amount: 350,
    pay: "zaad",
    phones: [102],
    days: 5,
  },
  {
    cat: "T09",
    desc: "Facebook job advert for a hotel in Dubai. They asked for $200 registration fee and $150 medical fee through eDahab. After paying they blocked me.",
    amount: 350,
    pay: "edahab",
    phones: [103],
    accounts: [["edahab", 103]],
    days: 8,
  },
  {
    cat: "T09",
    desc: "WhatsApp message offered a cleaning job abroad, asked for a registration fee of $200 to eDahab. Same company name as a Facebook advert.",
    amount: 200,
    pay: "edahab",
    phones: [103, 104],
    accounts: [["edahab", 103]],
    days: 9,
  },
  {
    cat: "T13",
    desc: "A man called saying he was from police CID and that my son was arrested. He asked for $500 bail through ZAAD immediately. My son was at home.",
    amount: 0,
    pay: "none",
    phones: [105],
    days: 4,
  },
  {
    cat: "T22",
    desc: "SMS said I won a car in a telecom lottery and must pay $80 tax to claim it. I did not pay.",
    pay: "none",
    phones: [106],
    days: 6,
  },
  {
    cat: "T15",
    desc: "Investment group on Telegram promised 30% weekly profit in USDT. I deposited $1,000 and could not withdraw. The admins left the group.",
    amount: 1000,
    pay: "crypto",
    phones: [107],
    days: 15,
  },
  {
    cat: null,
    desc: "Someone took over my WhatsApp and asked my relatives for money. Three relatives sent money to an EVC Plus number.",
    amount: 240,
    pay: "evcplus",
    phones: [108],
    accounts: [["evcplus", 108]],
    days: 1,
  },
  {
    cat: "T07",
    desc: "A caller said my ZAAD account would be blocked and asked me to read the code I received by SMS. After I gave the code money was taken from my account.",
    amount: 120,
    pay: "zaad",
    phones: [109],
    days: 1,
  },
  {
    cat: "T26",
    desc: "Someone I met online threatens to share private pictures unless I pay. I need help urgently and confidentially.",
    pay: "none",
    phones: [110],
    days: 0,
  },
  {
    cat: "T18",
    desc: "Ordered a phone from an Instagram shop, paid $180 by eDahab, the seller stopped answering and the page disappeared.",
    amount: 180,
    pay: "edahab",
    phones: [111],
    accounts: [["edahab", 111]],
    days: 12,
  },
];

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL });
  await c.connect();
  const existing = await c.query("SELECT count(*)::int AS n FROM users");
  if (existing.rows[0].n > 0 && !process.argv.includes("--force")) {
    console.log("Users already exist; skipping seed (use --force on an empty database only).");
    await c.end();
    return;
  }
  await c.query("BEGIN");
  const pw = await hash(DEMO_PASSWORD, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const agency = await c.query(
    "INSERT INTO agencies (code, name) VALUES ('DEMO-CID', 'Demo Cyber & Financial Crime Unit (fictional)') RETURNING id",
  );
  const ids: Record<string, string> = {};
  for (const u of USERS) {
    const r = await c.query(
      `INSERT INTO users (staff_id, full_name, email, agency_id, password_hash, mfa_enabled, mfa_secret_enc, must_change_password)
       VALUES ($1,$2,$3,$4,$5,true,NULL,false) RETURNING id`,
      [u.staffId, u.name, `${u.staffId.toLowerCase()}@slss.example`, agency.rows[0].id, pw],
    );
    const id = r.rows[0].id as string;
    ids[u.staffId] = id;
    await c.query("UPDATE users SET mfa_secret_enc = $1 WHERE id = $2", [enc(DEMO_TOTP_SECRET, `mfa:${id}`), id]);
    for (const role of u.roles) await c.query("INSERT INTO user_roles (user_id, role_code) VALUES ($1,$2)", [id, role]);
  }

  const reportIds: string[] = [];
  const pinHash = await hash("123456", { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  let i = 0;
  for (const r of REPORTS) {
    i++;
    const AL = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const ref = `SLSS-2026-DEMX${AL[i]}${AL[(i * 7) % AL.length]}`; // fictional demo references
    const sensitive = r.cat === "T26";
    const sug = await c.query("SELECT code FROM suggest_scam_category($1) LIMIT 1", [r.desc]);
    const row = await c.query(
      `INSERT INTO reports (reference, tracking_pin_hash, category_code, suggested_code, description, incident_at, incident_precision,
         amount_lost, currency, payment_method, reporter_contact_enc, consent_version, consent_at, sensitivity, created_at)
       VALUES ($1,$2,$3,$4,$5, now() - make_interval(days => $6) - interval '3 hours', 'exact', $7, $8, $9, $10, '2026-11-30', now(), $11, now() - make_interval(days => $6))
       RETURNING id`,
      [
        ref,
        pinHash,
        r.cat,
        sug.rows[0]?.code ?? null,
        r.desc,
        r.days,
        r.amount ?? null,
        r.amount !== undefined ? "USD" : null,
        r.pay,
        r.contact ? enc(r.contact, "reporter_contact") : null,
        sensitive ? "sensitive" : "standard",
      ],
    );
    const rid = row.rows[0].id as string;
    reportIds.push(rid);
    for (const p of r.phones) {
      const ph = await c.query(
        "INSERT INTO phone_numbers (e164) VALUES ($1) ON CONFLICT (e164) DO UPDATE SET last_reported_at = now() RETURNING id",
        [N(p)],
      );
      await c.query("INSERT INTO report_phone_numbers VALUES ($1,$2) ON CONFLICT DO NOTHING", [rid, ph.rows[0].id]);
    }
    for (const [prov, num] of r.accounts ?? []) {
      const ac = await c.query(
        "INSERT INTO mobile_money_accounts (provider, account_number) VALUES ($1,$2) ON CONFLICT (provider, account_number) DO UPDATE SET last_reported_at = now() RETURNING id",
        [prov, N(num)],
      );
      await c.query("INSERT INTO report_accounts VALUES ($1,$2) ON CONFLICT DO NOTHING", [rid, ac.rows[0].id]);
    }
    await c.query(
      "INSERT INTO audit_logs (actor_type, action, target_type, target_id, details) VALUES ('public','report.submitted','report',$1,'{\"seed\":true}')",
      [rid],
    );
  }
  // Duplicate suggestion for the two wrong-transfer reports and the two job reports
  await c.query(
    'INSERT INTO duplicate_links (report_id, related_report_id, score, reasons) VALUES ($1,$2,0.82,\'["shared_identifier","similar_description"]\'), ($3,$4,0.65,\'["shared_identifier"]\')',
    [reportIds[1], reportIds[0], reportIds[4], reportIds[3]],
  );

  // Cases
  const sup = ids["JSL-SP-0107"]!,
    inv1 = ids["JSL-CY-0412"]!,
    inv2 = ids["JSL-CY-0388"]!;
  async function mkCase(
    n: number,
    title: string,
    cat: string,
    status: string,
    priority: string,
    sens: string,
    reports: number[],
    lead: string,
  ) {
    const cs = await c.query(
      `INSERT INTO cases (case_number, title, status, priority, sensitivity, category_code, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [`CID-2026-${String(n).padStart(5, "0")}`, title, status, priority, sens, cat, sup],
    );
    const id = cs.rows[0].id as string;
    await c.query(
      "INSERT INTO case_status_history (case_id, to_status, changed_by, reason) VALUES ($1,'new',$2,'Created from report')",
      [id, sup],
    );
    if (status !== "new")
      await c.query("INSERT INTO case_status_history (case_id, from_status, to_status, changed_by) VALUES ($1,'new',$2,$3)", [
        id,
        status,
        sup,
      ]);
    await c.query("INSERT INTO case_assignments (case_id, user_id, role, assigned_by) VALUES ($1,$2,'lead',$3)", [id, lead, sup]);
    for (const r of reports)
      await c.query("UPDATE reports SET status='linked', case_id=$1, triaged_by=$2, triaged_at=now() WHERE id=$3", [
        id,
        sup,
        reportIds[r],
      ]);
    await c.query(
      "INSERT INTO audit_logs (actor_id, actor_type, action, target_type, target_id) VALUES ($1,'user','case.created','case',$2)",
      [sup, id],
    );
    return id;
  }
  await c.query("SELECT setval('case_number_seq', 10)");
  const c1 = await mkCase(
    1,
    '"Wrong transfer" refund scam — ZAAD +25200555 0101',
    "T05",
    "investigating",
    "high",
    "standard",
    [0],
    inv2,
  );
  const c2 = await mkCase(2, "Fake overseas job adverts — eDahab", "T09", "assigned", "medium", "standard", [3, 4], inv1);
  const c3 = await mkCase(3, "Police impersonation — bail demand", "T13", "investigating", "high", "standard", [5], inv1);
  await mkCase(4, "Sextortion — confidential", "T26", "assigned", "critical", "sensitive", [10], inv1);
  await c.query("INSERT INTO internal_notes (case_id, author_id, body) VALUES ($1,$2,$3),($1,$4,$5),($6,$7,$8)", [
    c1,
    inv2,
    "Two victims so far. Both describe the same caller script. Requested supervisor review for public alert.",
    sup,
    "Agreed. Drafting alert for the wrong-transfer pattern.",
    c3,
    inv1,
    "Caller claimed to be from CID. No officer with that name. Flagged for public warning about fake officers.",
  ]);
  await c.query(
    "INSERT INTO referrals (case_id, target_institution, purpose, legal_basis, requested_by) VALUES ($1,$2,$3,$4,$5)",
    [
      c2,
      "Mobile-money provider (placeholder — no agreement in place)",
      "Request preservation of transaction records for the wallet used to collect registration fees.",
      "Placeholder: cite the applicable provision once confirmed by the legal adviser.",
      inv1,
    ],
  );
  void c2;

  // Public status set by supervisor (fictional)
  await c.query(
    "UPDATE phone_numbers SET public_status='verified_alert', public_note_en='Used in the \"wrong transfer\" refund scam. Do not send money.', public_note_so='Waxaa loo isticmaalay khiyaanada \"lacag khalad ah ayaa laguugu diray\". Ha u dirin lacag.', public_updated_at=now(), public_updated_by=$1 WHERE e164=$2",
    [sup, N(101)],
  );
  await c.query(
    "UPDATE mobile_money_accounts SET public_status='verified_alert', public_note_en='Wallet linked to verified refund-scam reports.', public_note_so='Akoon ku xiran warbixinno khiyaano oo la xaqiijiyay.', public_updated_at=now(), public_updated_by=$1 WHERE account_number=$2",
    [sup, N(101)],
  );
  await c.query(
    "UPDATE phone_numbers SET public_status='under_review', public_note_en='Reports about fake job offers are being reviewed.', public_note_so='Warbixinno ku saabsan shaqo been ah ayaa la eegayaa.', public_updated_at=now(), public_updated_by=$1 WHERE e164=$2",
    [sup, N(103)],
  );
  await c.query(
    "UPDATE phone_numbers SET public_status='reported', public_note_en='Reported for a prize/lottery message. Not verified.', public_note_so='Waxaa loo soo sheegay fariin abaalmarin. Lama xaqiijin.', public_updated_at=now(), public_updated_by=$1 WHERE e164=$2",
    [sup, N(106)],
  );

  // Alerts: author = analyst or investigator, approver = supervisor (two-person rule)
  const anl = ids["ANL-0201"]!;
  const alerts = [
    [
      "wrong-transfer-refund-scam",
      "warning",
      "T05",
      '"Wrong transfer" refund scam',
      'Khiyaanada "lacag khalad ah ayaa laguugu diray"',
      "Scammers send a fake payment SMS, then call asking you to return money that never arrived.",
      "Khiyaanooleyaal ayaa diraya SMS lacag-dhigis oo been ah, kadibna ku wacaya si aad u celiso lacag aan weligeed kuu imaan.",
      "Several people have reported receiving an SMS that looks like a mobile-money credit message, followed by a call from someone who says the money was sent by mistake. The SMS comes from an ordinary phone number, and the victim's real balance does not change.",
      "Dad dhowr ah ayaa soo sheegay inay heleen SMS u eg fariinta lacag-dhigista, kadibna qof ayaa wacay oo sheegay in lacagta khalad lagu soo diray. SMS-ku wuxuu ka yimaadaa lambar caadi ah, haraaga dhabta ahna isma beddelo.",
      "Check your real balance with the official menu before sending anything back. Genuine refunds are handled by the provider, not by strangers.",
      "Ka hubi haraagaaga menu-ga rasmiga ah ka hor intaadan wax celin. Celinta dhabta ah waxaa qabta adeeg-bixiyaha, ma aha dad aanad aqoon.",
    ],
    [
      "fake-police-bail-calls",
      "critical",
      "T13",
      'Callers pretending to be police demand "bail" money',
      'Dad iska dhigaya boolis oo dalbanaya lacag "damiin"',
      "Real police officers never ask for bail or fines by phone or mobile money.",
      "Booliska dhabta ah weligood kuma dalbaan damiin ama ganaax taleefan ama lacag mobile.",
      "People have reported calls from someone claiming to be a CID officer, saying a family member has been arrested and demanding immediate payment.",
      "Dad ayaa soo sheegay wicitaanno ka yimid qof sheeganaya inuu yahay sarkaal CID, oo leh qof qoyska ka mid ah ayaa la xiray, oo dalbanaya lacag degdeg ah.",
      "Hang up. Call your family member directly, or visit the police station in person.",
      "Dhig taleefanka. Si toos ah u wac qofka qoyskaaga ah, ama si toos ah u tag saldhigga booliska.",
    ],
    [
      "fake-overseas-jobs-registration-fee",
      "warning",
      "T09",
      "Fake overseas jobs that ask for a registration fee",
      "Shaqooyin dibadda ah oo been ah oo dalbanaya kharash diiwaangelin",
      "Adverts on Facebook and WhatsApp promise jobs abroad in exchange for registration and medical fees.",
      "Xayeysiisyo Facebook iyo WhatsApp ah ayaa ballanqaada shaqo dibadda ah haddii la bixiyo kharash diiwaangelin iyo caafimaad.",
      "Several reports describe the same pattern: a job offer abroad, followed by a request for fees through mobile money, after which the contact disappears.",
      "Warbixinno dhowr ah ayaa sharxaya isla qaab: shaqo dibadda ah, kadib codsi kharash ah oo lacag mobile lagu diro, kadibna qofkii wuu la waayaa.",
      "Legitimate employers do not charge you to apply. Verify any agency with the relevant ministry before paying.",
      "Shaqo-bixiyeyaasha dhabta ahi lacag kaama qaadaan codsiga. Hubi wakaalad kasta ka hor intaadan bixin.",
    ],
  ];
  for (const [slug, sev, cat, tEn, tSo, sEn, sSo, bEn, bSo, aEn, aSo] of alerts) {
    await c.query(
      `INSERT INTO alerts (slug, severity, category_code, title_en, title_so, summary_en, summary_so, body_en, body_so, advice_en, advice_so, status, created_by, approved_by, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'published',$12,$13, now() - interval '1 day')`,
      [slug, sev, cat, tEn, tSo, sEn, sSo, bEn, bSo, aEn, aSo, anl, sup],
    );
  }
  await c.query(
    `INSERT INTO alerts (slug, severity, category_code, title_en, title_so, summary_en, summary_so, body_en, body_so, status, created_by)
     VALUES ('otp-code-theft-calls','warning','T07','Never read out SMS codes to callers','Ha u akhrin koodhadhka SMS dad ku soo wacay',
     'Callers claim your account will be blocked and ask for the code you just received.','Dad ayaa sheegaya in akoonkaaga la xannibayo oo ku weydiinaya koodhka aad heshay.',
     'Draft body for review.','Qoraal qabyo ah oo dib u eegis u baahan.','pending_approval',$1)`,
    [anl],
  );
  await c.query("COMMIT");
  await c.end();
  console.log(`Seeded ${USERS.length} staff, ${REPORTS.length} reports, 4 cases, 4 alerts (fictional).`);
  console.log(`Demo password: ${DEMO_PASSWORD} · TOTP secret: ${DEMO_TOTP_SECRET} (development only)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
