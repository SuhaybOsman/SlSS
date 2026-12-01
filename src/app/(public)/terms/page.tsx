import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Callout } from "@/components/ui/callout";
import { getDict } from "@/lib/i18n";

export const metadata: Metadata = { title: "Terms of use" };

const content = {
  en: [
    [
      "Purpose",
      "SLSS helps the public report scams, check numbers and accounts, and learn about current scams. It is not an emergency service.",
    ],
    [
      "Honest reports",
      "Only report what you believe to be true. Knowingly false or malicious reports, including reports meant to harm a competitor or another person, may be an offence and may be referred to the authorities.",
    ],
    [
      "Checker results",
      'Checker results show only information that officers have reviewed for publication. A report is an allegation, not proof. "No public warning" does not mean a number or account is safe. Do not rely on the checker alone before paying.',
    ],
    [
      "Acceptable use",
      "Do not use automated tools to query the checker in bulk, attempt to access data that is not public, test the security of the service without written permission, or upload malicious files. Such activity is logged and may be reported.",
    ],
    [
      "Content",
      "Alerts and guides are general safety information. They are reviewed before publication but may change as new information becomes available.",
    ],
    [
      "Responsible disclosure",
      "If you find a security problem, report it through the official contact channel once published. Do not access or change data that is not yours.",
    ],
  ],
  so: [
    [
      "Ujeeddada",
      "SLSS waxay dadweynaha ka caawisaa soo sheegidda khiyaanada, hubinta lambarrada iyo akoonnada, iyo barashada khiyaanooyinka socda. Ma aha adeeg degdeg ah.",
    ],
    [
      "Warbixin run ah",
      "Kaliya soo sheeg waxa aad rumaysan tahay inay run yihiin. Warbixinno been ah oo ula kac ah ama xumaan ah, oo ay ku jiraan kuwa loogu talagalay in lagu waxyeeleeyo ganacsade kale ama qof kale, waxay noqon karaan dembi waxaana loo gudbin karaa mas'uuliyiinta.",
    ],
    [
      "Natiijooyinka hubinta",
      'Natiijooyinka hubintu waxay muujinayaan kaliya macluumaadka ay saraakiishu u oggolaadeen daabacaadda. Warbixin waa eedeyn, ma aha caddayn. "Digniin dadweyne ma jirto" macnaheedu ma aha in lambar ama akoon ammaan yahay. Ha ku tiirsanaan hubinta oo keliya ka hor intaadan bixin.',
    ],
    [
      "Isticmaalka la oggol yahay",
      "Ha isticmaalin qalab toos ah oo hubinta si badan u weydiiya, ha isku dayin inaad gasho xog aan dadweyne ahayn, ha tijaabin ammaanka adeegga oggolaansho qoran la'aan, hana soo gelin faylal xun. Dhaqdhaqaaqyadan waa la diiwaangeliyaa waana la soo sheegi karaa.",
    ],
    [
      "Nuxurka",
      "Digniinaha iyo tilmaamaha waa macluumaad badbaado guud. Waa la eegaa ka hor daabacaadda laakiin way isbeddeli karaan marka macluumaad cusub yimaado.",
    ],
    [
      "Soo sheegidda dhibaatooyinka ammaanka",
      "Haddii aad hesho dhibaato ammaan, ku soo sheeg kanaalka xiriirka rasmiga ah marka la daabaco. Ha gelin hana beddelin xog aan adiga kuu lahayn.",
    ],
  ],
};

export default async function TermsPage() {
  const { lang, t } = await getDict();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <PageHeader title={t.terms.title} lead={lang === "so" ? "Nooca: 2026-11-30 (qabyo)" : "Version 2026-11-30 (draft)"} />
      <Callout tone="warn" className="mb-6">
        {lang === "so"
          ? "Qabyo: waa in qareen dib u eegaa ka hor bilaabidda."
          : "Draft: must be reviewed by a lawyer before launch."}
      </Callout>
      <div className="prose-slss">
        {content[lang].map(([h, p]) => (
          <section key={h}>
            <h2>{h}</h2>
            <p>{p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
