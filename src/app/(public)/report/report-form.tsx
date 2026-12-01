"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, Paperclip, Plus, ShieldAlert, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ApiError, api } from "@/lib/api-client";
import type { Dict } from "@/lib/i18n/en";
import { normalizeAccount, normalizePhone, MOBILE_MONEY_PROVIDERS } from "@/lib/identifiers";
import { CURRENCIES, PAYMENT_METHODS } from "@/lib/validation";
import { cn } from "@/lib/cn";

type Group = { code: string; name: string; sensitive: boolean; categories: { code: string; name: string }[] };

const formSchema = z.object({
  categoryCode: z.string().optional(),
  description: z.string().trim().min(20).max(5000),
  incidentDate: z.string().optional(),
  incidentTime: z.string().optional(),
  amountLost: z
    .string()
    .max(12)
    .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 1e8), "invalid")
    .optional(),
  currency: z.enum(CURRENCIES),
  paymentMethod: z.enum(PAYMENT_METHODS),
  phoneNumbers: z
    .array(z.object({ value: z.string().refine((v) => !v.trim() || normalizePhone(v) !== null, "invalid_phone") }))
    .max(5),
  accounts: z
    .array(z.object({ provider: z.enum(MOBILE_MONEY_PROVIDERS), number: z.string() }))
    .max(5)
    .superRefine((arr, ctx) =>
      arr.forEach((a, i) => {
        if (a.number.trim() && !normalizeAccount(a.provider, a.number))
          ctx.addIssue({ code: "custom", path: [i, "number"], message: "invalid_account" });
      }),
    ),
  reporterName: z.string().max(120).optional(),
  reporterContact: z.string().max(120).optional(),
  consent: z.literal(true),
  website: z.string().max(0).optional(),
});
type FormValues = z.infer<typeof formSchema>;

const STEP_FIELDS: (keyof FormValues)[][] = [
  ["categoryCode", "description", "incidentDate", "incidentTime", "amountLost", "currency", "paymentMethod"],
  ["phoneNumbers", "accounts"],
  [],
  ["reporterName", "reporterContact", "consent"],
];

const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/ogg,audio/mp4";

export function ReportForm({ groups, t, f }: { groups: Group[]; t: Dict["report"]; f: Dict["form"] }) {
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<{ reference: string; pin: string; sensitive: boolean } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: { paymentMethod: "none", currency: "USD", phoneNumbers: [{ value: "" }], accounts: [], description: "" },
  });
  const { register, handleSubmit, watch, formState, trigger, control } = form;
  const phones = useFieldArray({ control, name: "phoneNumbers" });
  const accounts = useFieldArray({ control, name: "accounts" });
  const errors = formState.errors;

  const sensitiveCodes = useMemo(
    () => new Set(groups.filter((g) => g.sensitive).flatMap((g) => g.categories.map((c) => c.code))),
    [groups],
  );
  const category = watch("categoryCode");
  const isSensitive = !!category && sensitiveCodes.has(category);
  const payment = watch("paymentMethod");

  const go = async (to: number) => {
    if (to > step) {
      const ok = await trigger(STEP_FIELDS[step] as (keyof FormValues)[]);
      if (!ok) return;
    }
    setStep(to);
    headingRef.current?.focus();
  };

  const onFiles = (list: FileList | null) => {
    setFileError(null);
    if (!list) return;
    const next = [...files, ...Array.from(list)].slice(0, MAX_FILES);
    if (next.some((x) => x.size > MAX_BYTES || !ACCEPT.split(",").includes(x.type))) {
      setFileError(t.errors.file);
      return;
    }
    setFiles(next);
  };

  const onSubmit = handleSubmit(async (v) => {
    setServerError(null);
    const payload = {
      categoryCode: v.categoryCode || undefined,
      description: v.description,
      incidentDate: v.incidentDate || undefined,
      incidentTime: v.incidentTime || undefined,
      amountLost: v.amountLost ? Number(v.amountLost) : undefined,
      currency: v.amountLost ? v.currency : undefined,
      paymentMethod: v.paymentMethod,
      phoneNumbers: v.phoneNumbers.map((p) => p.value.trim()).filter(Boolean),
      accounts: v.accounts.filter((a) => a.number.trim()),
      reporterName: v.reporterName || undefined,
      reporterContact: v.reporterContact || undefined,
      consent: true,
      website: v.website || undefined,
    };
    const fd = new FormData();
    fd.set("payload", JSON.stringify(payload));
    if (!isSensitive) files.forEach((file) => fd.append("files", file, file.name));
    try {
      const r = await api<{ reference: string; pin: string; sensitive: boolean }>("/api/public/reports", { form: fd });
      setResult(r);
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) setServerError(t.errors.rate);
      else if (e instanceof ApiError && (e.status === 415 || e.status === 413)) setServerError(t.errors.file);
      else if (e instanceof ApiError && e.status === 422) setServerError(e.message);
      else setServerError(t.errors.generic);
    }
  });

  if (result) return <Success r={result} t={t} />;

  const err = (e?: unknown) => (e ? f.invalid : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <ol className="grid grid-cols-4 gap-2" aria-label="Progress">
        {t.steps.map((label, i) => (
          <li key={label} className="space-y-1.5">
            <div className={cn("h-1 rounded-full", i <= step ? "bg-brand-700" : "bg-line")} />
            <p
              className={cn("hidden text-xs sm:block", i === step ? "font-medium text-ink" : "text-subtle")}
              aria-current={i === step ? "step" : undefined}
            >
              {label}
            </p>
          </li>
        ))}
      </ol>
      <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
        {t.steps[step]}
      </h2>

      {/* Honeypot (hidden from people and assistive tech) */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input tabIndex={-1} autoComplete="off" {...register("website")} />
        </label>
      </div>

      <Card>
        <CardBody className="space-y-5">
          {step === 0 && (
            <>
              <Field label={t.category} htmlFor="categoryCode" hint={t.categoryHint} optionalLabel={f.optional}>
                <Select id="categoryCode" {...register("categoryCode")}>
                  <option value="">{t.notSure}</option>
                  {groups.map((g) => (
                    <optgroup key={g.code} label={g.name}>
                      {g.categories.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </Field>
              {isSensitive ? (
                <Callout tone="warn">
                  <span className="flex gap-2">
                    <ShieldAlert aria-hidden className="size-4 shrink-0" /> {t.sensitiveWarning}
                  </span>
                </Callout>
              ) : null}
              <Field
                label={t.description}
                htmlFor="description"
                hint={t.descriptionHint}
                required
                error={err(errors.description)}
              >
                <Textarea
                  id="description"
                  rows={6}
                  maxLength={5000}
                  aria-invalid={!!errors.description}
                  aria-describedby="description-hint"
                  {...register("description")}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.date} htmlFor="incidentDate" optionalLabel={f.optional}>
                  <Input
                    id="incidentDate"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    {...register("incidentDate")}
                  />
                </Field>
                <Field label={t.time} htmlFor="incidentTime" optionalLabel={f.optional}>
                  <Input id="incidentTime" type="time" {...register("incidentTime")} />
                </Field>
              </div>
              <Field label={t.payment} htmlFor="paymentMethod">
                <Select id="paymentMethod" {...register("paymentMethod")}>
                  {PAYMENT_METHODS.map((p) => (
                    <option key={p} value={p}>
                      {t.payments[p]}
                    </option>
                  ))}
                </Select>
              </Field>
              {payment !== "none" ? (
                <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                  <Field label={t.amount} htmlFor="amountLost" optionalLabel={f.optional} error={err(errors.amountLost)}>
                    <Input
                      id="amountLost"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-invalid={!!errors.amountLost}
                      {...register("amountLost")}
                    />
                  </Field>
                  <Field label={t.currency} htmlFor="currency">
                    <Select id="currency" {...register("currency")}>
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
              ) : null}
            </>
          )}

          {step === 1 && (
            <>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">{t.phones}</legend>
                <p className="text-xs text-muted">{t.phonesHint}</p>
                {phones.fields.map((fld, i) => (
                  <div key={fld.id} className="flex gap-2">
                    <Input
                      aria-label={`${t.phones} ${i + 1}`}
                      inputMode="tel"
                      autoComplete="off"
                      placeholder="063 4xxxxxx"
                      aria-invalid={!!errors.phoneNumbers?.[i]?.value}
                      {...register(`phoneNumbers.${i}.value` as const)}
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => phones.remove(i)} aria-label={t.remove}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                ))}
                {errors.phoneNumbers ? <p className="text-xs text-danger">{f.invalid}</p> : null}
                {phones.fields.length < 5 ? (
                  <Button type="button" variant="secondary" size="sm" onClick={() => phones.append({ value: "" })}>
                    <Plus aria-hidden /> {t.add}
                  </Button>
                ) : null}
              </fieldset>
              <fieldset className="space-y-3 border-t border-line pt-5">
                <legend className="text-sm font-medium">{t.accounts}</legend>
                {accounts.fields.map((fld, i) => (
                  <div key={fld.id} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                    <Select aria-label={t.provider} {...register(`accounts.${i}.provider` as const)}>
                      {MOBILE_MONEY_PROVIDERS.map((p) => (
                        <option key={p} value={p}>
                          {t.payments[p]}
                        </option>
                      ))}
                    </Select>
                    <Input
                      aria-label={t.accountNumber}
                      autoComplete="off"
                      aria-invalid={!!errors.accounts?.[i]?.number}
                      {...register(`accounts.${i}.number` as const)}
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => accounts.remove(i)} aria-label={t.remove}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                ))}
                {errors.accounts ? <p className="text-xs text-danger">{f.invalid}</p> : null}
                {accounts.fields.length < 5 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => accounts.append({ provider: "zaad", number: "" })}
                  >
                    <Plus aria-hidden /> {t.add}
                  </Button>
                ) : null}
              </fieldset>
            </>
          )}

          {step === 2 && (
            <div className="space-y-3">
              {isSensitive ? (
                <Callout tone="warn">{t.sensitiveWarning}</Callout>
              ) : (
                <>
                  <p className="text-sm text-muted">{t.evidenceHint}</p>
                  <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-canvas px-4 py-8 text-center text-sm text-muted hover:border-brand-600">
                    <Paperclip aria-hidden className="size-5" />
                    <span>{t.evidence}</span>
                    <input
                      type="file"
                      multiple
                      accept={ACCEPT}
                      className="sr-only"
                      onChange={(e) => onFiles(e.target.files)}
                      disabled={files.length >= MAX_FILES}
                    />
                  </label>
                  {fileError ? (
                    <p role="alert" className="text-xs text-danger">
                      {fileError}
                    </p>
                  ) : null}
                  <ul className="space-y-2">
                    {files.map((file, i) => (
                      <li
                        key={`${file.name}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                      >
                        <span className="truncate">{file.name}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                          {t.remove}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {step === 3 && (
            <>
              <div className="space-y-1">
                <h3 className="text-sm font-medium">{t.contactTitle}</h3>
                <p className="text-xs text-muted">{t.contactHint}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.name} htmlFor="reporterName" optionalLabel={f.optional}>
                  <Input id="reporterName" autoComplete="name" maxLength={120} {...register("reporterName")} />
                </Field>
                <Field label={t.contact} htmlFor="reporterContact" optionalLabel={f.optional}>
                  <Input id="reporterContact" autoComplete="tel" maxLength={120} {...register("reporterContact")} />
                </Field>
              </div>
              <div className="space-y-2 border-t border-line pt-5">
                <h3 className="text-sm font-medium">{t.consentTitle}</h3>
                <label className="flex gap-3 text-sm text-muted">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-brand-700"
                    aria-invalid={!!errors.consent}
                    {...register("consent")}
                  />
                  <span>
                    {t.consent}{" "}
                    <Link href="/privacy" className="text-brand-700 underline" target="_blank">
                      Privacy
                    </Link>
                  </span>
                </label>
                {errors.consent ? <p className="text-xs text-danger">{f.required}</p> : null}
                <p className="text-xs text-subtle">{t.allegation}</p>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {serverError ? <Callout tone="danger">{serverError}</Callout> : null}

      <div className="flex justify-between gap-3">
        <Button type="button" variant="secondary" onClick={() => go(step - 1)} disabled={step === 0}>
          {t.back}
        </Button>
        {step < 3 ? (
          <Button type="button" onClick={() => go(step + 1)}>
            {t.next}
          </Button>
        ) : (
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? t.sending : t.submit}
          </Button>
        )}
      </div>
    </form>
  );
}

function Success({ r, t }: { r: { reference: string; pin: string; sensitive: boolean }; t: Dict["report"] }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(`${r.reference} / PIN ${r.pin}`).catch(() => undefined);
    setCopied(true);
  };
  return (
    <div className="space-y-6" role="status">
      <Callout tone="ok" title={t.successTitle}>
        {t.successLead}
      </Callout>
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <div>
            <p className="text-xs text-muted">{t.reference}</p>
            <p className="font-mono text-xl font-semibold tracking-wide" data-testid="reference">
              {r.reference}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">{t.pin}</p>
            <p className="font-mono text-xl font-semibold tracking-widest" data-testid="pin">
              {r.pin}
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? t.copied : t.copy}
          </Button>
        </CardBody>
      </Card>
      {r.sensitive ? <Callout tone="info">{t.sensitiveNext}</Callout> : null}
      <section>
        <h2 className="mb-3 font-semibold">{t.whatNow}</h2>
        <ul className="space-y-2">
          {t.whatNowItems.map((i) => (
            <li key={i} className="flex gap-2 text-sm text-muted">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-700" /> {i}
            </li>
          ))}
        </ul>
      </section>
      <Link href="/track" className="text-sm font-medium text-brand-700 underline">
        {t.trackLink}
      </Link>
    </div>
  );
}
