import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Callout } from "@/components/ui/callout";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Privacy" };

const content = {
  en: [
    {
      h: "Who we are",
      p: [
        "Somaliland Scam Shield (SLSS) receives scam reports and publishes public safety warnings. The operating authority and its contact details will be named here before launch.",
      ],
    },
    {
      h: "What we collect",
      p: [
        "What you choose to tell us in a report: what happened, dates, amounts, phone numbers or accounts used by the scammer, and any files you upload.",
        "Optional contact details if you want an officer to contact you.",
        "A keyed (one-way) fingerprint of your network address, used only to stop abuse. We do not store your raw IP address with your report.",
        "For the checker: a one-way fingerprint of the number you searched, to detect mass searching. We do not keep the number itself in the search log.",
      ],
    },
    {
      h: "What we do not collect",
      p: [
        "We do not need your PIN, passwords or verification codes, and we will never ask for them.",
        "For blackmail or intimate-image cases we do not accept the images themselves through this website.",
      ],
    },
    {
      h: "How we use it",
      p: [
        "To investigate and prevent scams, link related reports, and publish warnings after review by two officers.",
        "Automatic suggestions (for example the scam category or possible duplicates) only help officers. They never decide anything on their own.",
      ],
    },
    {
      h: "Who can see it",
      p: [
        "Only officers assigned to a case can see its details. Sensitive cases are restricted further. Administrators cannot see case content.",
        "Every access is recorded in a tamper-evident audit log.",
        "Information may be shared with another authorised institution only where the law allows and a second officer approves the referral.",
      ],
    },
    {
      h: "What is public",
      p: [
        "Published alerts and the public status of a phone number or account, only after officer review. We never publish the names or contact details of people who report, and we do not publish anyone's identity just because their number was reported.",
      ],
    },
    {
      h: "Security",
      p: [
        "Data is encrypted in transit and at rest. Contact details and files are encrypted separately. Uploaded files are checked and image metadata is removed.",
      ],
    },
    {
      h: "How long we keep it",
      p: [
        "Reports and evidence are kept for up to seven years unless the law requires otherwise, then deleted. Search logs are kept for a shorter period for abuse detection.",
      ],
    },
    {
      h: "Your choices",
      p: [
        "You can report without giving your name. You can add information to your report with your reference number and PIN. Requests about your data can be made through the official contact channels once published.",
      ],
    },
  ],
  so: [
    {
      h: "Cidda aan nahay",
      p: [
        "Somaliland Scam Shield (SLSS) waxay qaabilaysaa warbixinnada khiyaanada waxayna daabacdaa digniinaha badbaadada dadweynaha. Hay'adda maamulaysa iyo xiriirkeeda halkan ayaa lagu magacaabi doonaa ka hor bilaabidda.",
      ],
    },
    {
      h: "Waxa aan ururino",
      p: [
        "Waxa aad doorato inaad warbixinta noogu sheegto: waxa dhacay, taariikhaha, lacagaha, lambarrada ama akoonnada uu khiyaanoolahu isticmaalay, iyo faylasha aad soo geliso.",
        "Xiriirkaaga (ikhtiyaari) haddii aad rabto in sarkaal kula soo xiriiro.",
        "Faraha (fingerprint) hal-dhinac ah oo ka mid ah cinwaanka shabakaddaada, oo loo isticmaalo kaliya joojinta xadgudubka. Cinwaanka IP-ga ee cayriin lama kaydiyo.",
        "Hubinta lambarka: faraha hal-dhinac ah ee lambarka aad raadisay, si loo ogaado raadin badan. Lambarka laftiisa laguma kaydiyo diiwaanka raadinta.",
      ],
    },
    {
      h: "Waxa aanan ururin",
      p: [
        "Uma baahnin PIN-kaaga, furayaasha sirta ah ama koodhadhka xaqiijinta, weligeenna kuma weydiin doonno.",
        "Kiisaska baadka ama sawirrada gaarka ah, sawirrada laftooda kama aqbalno website-kan.",
      ],
    },
    {
      h: "Sida aan u isticmaalno",
      p: [
        "Baaritaanka iyo ka hortagga khiyaanada, isku xirka warbixinnada, iyo daabacaadda digniinaha kadib markii laba sarkaal ay dib u eegaan.",
        "Talooyinka tooska ah (tusaale nooca khiyaanada ama warbixinnada isku mid ah) waxay kaliya caawiyaan saraakiisha. Weligood keligood go'aan ma gaaraan.",
      ],
    },
    {
      h: "Cidda arki karta",
      p: [
        "Kaliya saraakiisha loo xilsaaray kiis ayaa arki kara faahfaahintiisa. Kiisaska xasaasiga ah waa la sii xaddidaa. Maamulayaasha nidaamku ma arki karaan nuxurka kiisaska.",
        "Gelitaan kasta waxaa lagu diiwaangeliyaa diiwaan aan la beddeli karin.",
        "Macluumaadka waxaa la wadaagi karaa hay'ad kale oo la oggolaaday kaliya marka sharcigu oggol yahay oo sarkaal labaad oggolaado.",
      ],
    },
    {
      h: "Waxa dadweynaha loo bandhigo",
      p: [
        "Digniinaha la daabacay iyo xaaladda dadweyne ee lambar ama akoon, kaliya kadib dib u eegis sarkaal. Weligeen ma daabacno magacyada ama xiriirka dadka soo sheega, mana daabacno aqoonsiga qof sababtoo ah lambarkiisa ayaa la soo sheegay.",
      ],
    },
    {
      h: "Ammaanka",
      p: [
        "Xogta waa la sir-qariyaa marka la gudbinayo iyo marka la kaydiyo. Xiriirka iyo faylasha si gaar ah ayaa loo sir-qariyaa. Faylasha waa la baaraa, xogta qarsoon ee sawirradana waa laga saaraa.",
      ],
    },
    {
      h: "Muddada aan hayno",
      p: [
        "Warbixinnada iyo caddaymaha waxaa la hayaa ilaa toddobo sano haddii aan sharcigu si kale u dhigin, kadibna waa la tirtiraa. Diiwaanka raadinta muddo ka gaaban ayaa la hayaa.",
      ],
    },
    {
      h: "Doorashadaada",
      p: [
        "Waad soo sheegi kartaa adigoon magacaaga bixin. Waxaad warbixintaada ku dari kartaa macluumaad adigoo isticmaalaya lambarka tixraaca iyo PIN-ka. Codsiyada ku saabsan xogtaada waxaa lagu samayn karaa kanaalada rasmiga ah marka la daabaco.",
      ],
    },
  ],
};

export default async function PrivacyPage() {
  const { lang, t } = await getDict();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.privacy.title} lead={lang === "so" ? "Nooca: 2026-11-30 (qabyo)" : "Version 2026-11-30 (draft)"} />
      <Callout tone="warn" className="mb-6">
        {lang === "so"
          ? "Qabyo: waa in qareen ka shaqeeya sharciga Somaliland uu dib u eegaa ka hor bilaabidda."
          : "Draft: must be reviewed by a lawyer familiar with Somaliland law before launch."}
      </Callout>
      <div className="prose-slss">
        {content[lang].map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p.length > 1 ? (
              <ul>
                {s.p.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : (
              <p>{s.p[0]}</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
