/**
 * Rule-based red flags for a suspicious message (SMS, WhatsApp, etc.).
 * Decision support for citizens and officers only: a message with no flags is
 * not proven safe, and flags do not prove a crime. No AI model is involved.
 */
export type SignalCode =
  | "asks_pin_or_code"
  | "urgency"
  | "money_request"
  | "prize_or_windfall"
  | "link"
  | "impersonation"
  | "wrong_transfer"
  | "job_or_visa_fee"
  | "threat"
  | "investment_returns";

type Rule = { code: SignalCode; weight: number; patterns: RegExp[] };

const RULES: Rule[] = [
  {
    code: "asks_pin_or_code",
    weight: 3,
    patterns: [/\bpin\b/i, /\botp\b/i, /verification code/i, /koodh?/i, /lambarka sirta/i, /furaha sirta/i],
  },
  {
    code: "urgency",
    weight: 1,
    patterns: [
      /\burgent\b/i,
      /immediately/i,
      /within \d+ (minutes?|hours?)/i,
      /degdeg/i,
      /hadda\b/i,
      /maanta kaliya/i,
      /last chance/i,
    ],
  },
  {
    code: "money_request",
    weight: 2,
    patterns: [/send (me )?(money|\$)/i, /\bfee\b/i, /lacag (ii )?(soo )?dir/i, /\bbixi\b/i, /kharash/i, /\$\s?\d+/],
  },
  {
    code: "prize_or_windfall",
    weight: 2,
    patterns: [
      /\bwon\b/i,
      /winner/i,
      /prize/i,
      /lottery/i,
      /ku guulays/i,
      /abaalmarin/i,
      /bakhtiyaa?nasiib/i,
      /inheritance/i,
      /dhaxal/i,
    ],
  },
  {
    code: "link",
    weight: 2,
    patterns: [/https?:\/\//i, /\bwww\./i, /\b[a-z0-9-]+\.(com|net|org|xyz|top|info|link|click|site)\b/i],
  },
  {
    code: "impersonation",
    weight: 2,
    patterns: [
      /\b(police|boolis|cid|ciidan|immigration|socdaal|ministry|wasaarad|bank|bangi)\b/i,
      /customer (care|service)/i,
      /xafiiska/i,
      /telesom|somtel|dahabshiil/i,
    ],
  },
  {
    code: "wrong_transfer",
    weight: 3,
    patterns: [/by mistake/i, /wrong number/i, /khalad.*(ugu|kuugu) diray/i, /dib (ii )?u celi/i, /send it back/i],
  },
  {
    code: "job_or_visa_fee",
    weight: 2,
    patterns: [/\b(job|shaqo)\b.*\b(fee|lacag|kharash)\b/i, /\b(visa|fiiso)\b/i, /registration fee/i, /diiwaangelin/i],
  },
  {
    code: "threat",
    weight: 3,
    patterns: [
      /\b(arrest|xabsi)\b/i,
      /will (share|post|publish)/i,
      /waan faafin/i,
      /hanjab/i,
      /sawir(ada|kaaga)/i,
      /\bexpose\b/i,
    ],
  },
  {
    code: "investment_returns",
    weight: 2,
    patterns: [
      /guaranteed (profit|return)/i,
      /double your/i,
      /\d+\s?% (profit|daily|weekly)/i,
      /faa'?iido/i,
      /\b(usdt|bitcoin|crypto)\b/i,
    ],
  },
];

export type MessageAnalysis = { score: number; level: "low" | "medium" | "high"; signals: SignalCode[] };

export function analyzeMessage(text: string): MessageAnalysis {
  const sample = text.slice(0, 2000);
  const signals: SignalCode[] = [];
  let score = 0;
  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(sample))) {
      signals.push(rule.code);
      score += rule.weight;
    }
  }
  const level = score >= 5 ? "high" : score >= 2 ? "medium" : "low";
  return { score, level, signals };
}
