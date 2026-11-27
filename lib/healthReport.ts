import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "./db";
import { evaluate, formatPct } from "./range";
import { sanitizeHtml } from "./sanitizeHtml";
import { aggregate } from "./weightUnit";

export const REPORT_MODEL = "claude-opus-5-5";
const LAST_MEASUREMENTS = 5; // per exam
const MAX_HISTORY_CHARS = 400_000; // plain text of the Ιστορικό that is sent to Claude
const MAX_EXAM_CHARS = 120_000; // plain text of the new exams that is sent to Claude

const greek = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");

// HTML of the Ιστορικό -> plain text for the prompt
const htmlToText = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h2|h3|li|ul|ol)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// Line that separates the report from the summary for the Ιστορικό in the answer of the model.
const SUMMARY_MARK = "===ΠΕΡΙΛΗΨΗ ΙΣΤΟΡΙΚΟΥ===";

const SYSTEM = `Είσαι βοηθός που συντάσσει ενημερωτικές αναφορές υγείας (Health Report) για τον ίδιο τον ασθενή, στα ελληνικά.
Σου δίνονται (1) το ιστορικό υγείας του ασθενή σε ελεύθερο κείμενο, (2) οι νέες εξετάσεις της περιόδου (γνωματεύσεις, αναλύσεις και φάρμακα), (3) οι νέες αιματολογικές και βιοχημικές εξετάσεις, με τα όρια αναφοράς και σήμανση όταν μια τιμή είναι εκτός ορίων, και (4) η μεταβολή του βάρους. Η περίοδος αναφέρεται στην αρχή των δεδομένων: οι ενότητες (2), (3) και (4) αφορούν ΜΟΝΟ αυτήν την περίοδο, ενώ το ιστορικό είναι το γενικό πλαίσιο.

Γράψε μια καθαρή, οργανωμένη αναφορά. Ξεκίνα με μία γραμμή «Περίοδος: …» και μετά τις ενότητες:
1. Σύνοψη (2-4 προτάσεις)
2. Νέες εξετάσεις: τι αναφέρουν οι γνωματεύσεις και οι αναλύσεις της περιόδου, και τα φάρμακα που ξεκίνησαν ή συνεχίζονται (συχνότητα, δόση, παρενέργειες αν αναφέρονται)
3. Αιματολογικές εξετάσεις: ποιες τιμές είναι εκτός ορίων, πόσο, και πώς άλλαξαν σε σχέση με την προηγούμενη μέτρηση (βελτίωση, επιδείνωση, σταθερή). Ομαδοποίησε τις σχετικές εξετάσεις.
4. Μεταβολή βάρους: αρχή και τέλος της περιόδου, συνολική μεταβολή, ρυθμός ανά εβδομάδα και αν είναι αργή ή απότομη.
5. Συσχέτιση με το ιστορικό: πώς τα νέα ευρήματα μπορεί να σχετίζονται με όσα αναφέρονται στο ιστορικό (ασθένειες, φάρμακα, εξετάσεις).
6. Σημεία προσοχής και προτάσεις για συζήτηση με τον γιατρό (εξετάσεις προς επανάληψη, θέματα προς διερεύνηση).
7. Σημείωση: η αναφορά είναι ενημερωτική και δεν αντικαθιστά την ιατρική γνώμη.

Κανόνες:
- Στηρίξου μόνο στα δεδομένα που σου δίνονται. Μην επινοείς τιμές, ημερομηνίες ή διαγνώσεις. Αν κάποια ενότητα δεν έχει νέα δεδομένα, γράψε μία πρόταση ότι δεν υπάρχουν νέα στοιχεία στην περίοδο.
- Μην βάζεις διάγνωση ούτε οδηγίες θεραπείας ή αλλαγής φαρμάκων. Πρότεινε συζήτηση με τον γιατρό.
- Βγάλε ΜΟΝΟ HTML, χωρίς markdown και χωρίς \`\`\`. Χρησιμοποίησε μόνο αυτές τις ετικέτες: <h2>, <h3>, <p>, <ul>, <ol>, <li>, <b>, <i>, <br>. Χωρίς ιδιότητες (attributes), πίνακες ή στυλ.
- Μην αναφέρεις και μη ζητάς ονόματα ή προσωπικά στοιχεία.

Μετά το τέλος της αναφοράς γράψε σε δική του γραμμή ακριβώς αυτό το διαχωριστικό:
${SUMMARY_MARK}
και κάτω από αυτό μια ΠΕΡΙΛΗΨΗ για το Ιστορικό του ασθενή (HTML με μόνο <p>, <ul>, <li>, <b>): 4 έως 8 σύντομες, πραγματολογικές γραμμές για ό,τι συνέβη στην περίοδο, δηλαδή νέες εξετάσεις και ευρήματα, φάρμακα που ξεκίνησαν ή άλλαξαν, σημαντικές αιματολογικές τιμές εκτός ορίων και η μεταβολή βάρους. Μόνο γεγονότα και ημερομηνίες, χωρίς προτάσεις, συμβουλές ή επανάληψη της αναφοράς.`;

export type ReportResult = { html: string; summary: string | null } | { error: string };

// Splits the answer of the model into the report and the summary for the Ιστορικό (both sanitized HTML; summary null when it is missing).
export function splitReport(raw: string): { html: string; summary: string | null } {
  const text = raw.replace(/^\s*```(?:html)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const i = text.indexOf(SUMMARY_MARK);
  const body = i < 0 ? text : text.slice(0, i);
  const sum = i < 0 ? "" : sanitizeHtml(text.slice(i + SUMMARY_MARK.length).replace(/^\s*```(?:html)?\s*/i, "").replace(/\s*```\s*$/, "").trim());
  return { html: sanitizeHtml(body.replace(/\s*```\s*$/, "").trim()), summary: sum.replace(/<[^>]*>|\s/g, "") ? sum : null };
}

// The Ιστορικό with the summary of a report added at its end, under a dated heading (the text the person wrote is kept as is).
export function addSummaryToHistory(historyHtml: string, seq: number, at: Date, summaryHtml: string): string {
  const day = at.toLocaleDateString("el-GR", { timeZone: "Europe/Athens" });
  return `${historyHtml}${historyHtml ? "\n" : ""}<h3>Περίληψη ανάλυσης ${seq} · ${day}</h3>\n${summaryHtml}`;
}

const athensDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" }); // YYYY-MM-DD
// Text of an exam record for the prompt: blank lines are dropped, and so are the lines that identify the patient
// (name, ΑΜΚΑ, hospital numbers, ...) and any long number, since the report doesn't need them.
const IDENTIFYING = /ΟΝΟΜΑΤΕΠΩΝΥΜΟ|ΕΠΩΝΥΜΟ|ΑΜΚΑ|Α\.Π\.|Α\.Μ\.|ΑΡ\.?\s*ΜΗΤΡΩΟΥ|ΣΧΕΣΗ ΜΕ|ΤΑΥΤΟΤΗΤΑ|ΑΔΤ|ΓΕΝΝΗΣΗΣ/i;
const noAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const examText = (html: string) =>
  htmlToText(html)
    .split("\n")
    .map((l) => l.replace(/[​\s]+/g, " ").trim())
    .filter((l) => l && !IDENTIFYING.test(noAccents(l)))
    .join("\n")
    .replace(/\d{9,}/g, "[αριθμός]");
const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n) + " …(συντομεύτηκε)" : t);

type Input = { history: string; exams: string; blood: string; weight: string; period: string; since: string | null };

// Builds the prompt data for a person. The period starts at the day of the previous report (when there is none: the
// most recent data, kept short). It has three parts: 1. the new exams (Εξετάσεις) with their drugs, 2. the new blood
// measurements (with the previous value for comparison), 3. the change of the weight.
async function buildInput(personId: number): Promise<Input | { error: string }> {
  const [person, hist, last] = await Promise.all([
    prisma.person.findUnique({ where: { id: personId } }),
    prisma.personHistory.findUnique({ where: { personId } }),
    prisma.healthReport.findFirst({ where: { personId }, orderBy: { seq: "desc" }, select: { createdAt: true } }),
  ]);
  const history = hist ? htmlToText(hist.html) : "";
  if (history.length > MAX_HISTORY_CHARS)
    return {
      error: `Το Ιστορικό είναι πολύ μεγάλο για ανάλυση (${history.length.toLocaleString("el-GR")} από ${MAX_HISTORY_CHARS.toLocaleString("el-GR")} χαρακτήρες). Μείωσέ το και δοκίμασε ξανά.`,
    };

  const since = last ? athensDay(last.createdAt) : null; // the day of the previous report
  const sinceDate = since ? new Date(since) : null;
  const today = athensDay(new Date());

  // 1. new exams (Εξετάσεις) with their drugs
  const exams = await prisma.generalExam.findMany({
    where: { personId, ...(sinceDate ? { date: { gte: sinceDate } } : {}) },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: since ? 30 : 15,
    omit: { prototype: true },
    include: { groupGen: true, examCase: true, drugs: { include: { drug: true }, orderBy: { startDate: "asc" } } },
  });
  const examBlocks: string[] = [];
  let examChars = 0;
  for (const e of exams) {
    const tag = [e.groupGen && `Ομάδα: ${e.groupGen.name.trim()}`, e.examCase && `Υπόθεση: ${e.examCase.name}`].filter(Boolean).join(", ");
    const parts = [`## ${greek(e.date)} · ${e.title}${tag ? ` (${tag})` : ""}`];
    if (e.text) parts.push("Γνωμάτευση: " + clip(examText(e.text), 3000));
    if (e.analysis) parts.push("Ανάλυση: " + clip(examText(e.analysis), 1500));
    for (const d of e.drugs) {
      const what = [d.drug.name, d.drug.strength, d.drug.form].filter(Boolean).join(" ");
      const det = [
        d.frequency && `συχνότητα ${d.frequency}`,
        d.dose && `δόση ${d.dose}`,
        d.route && `τρόπος ${d.route}`,
        `${greek(d.startDate)} – ${d.endDate ? greek(d.endDate) : "συνεχίζεται"}`,
        d.sideEffects && `παρενέργειες: ${d.sideEffects}`,
        d.notes && `παρατηρήσεις: ${d.notes}`,
      ]
        .filter(Boolean)
        .join(", ");
      parts.push(`Φάρμακο: ${what} — ${det}`);
    }
    const block = parts.join("\n");
    if (examChars + block.length > MAX_EXAM_CHARS) break;
    examChars += block.length;
    examBlocks.push(block);
  }
  if (exams.length > examBlocks.length) examBlocks.push(`(… και άλλες ${exams.length - examBlocks.length} εγγραφές δεν συμπεριλήφθηκαν λόγω μεγέθους)`);

  // 2. blood measurements: those of the period (the last 5 when there is no previous report) + the value just before the period
  const [items, before] = await Promise.all([
    prisma.bloodItem.findMany({
      orderBy: [{ groupId: "asc" }, { subgroupId: "asc" }, { id: "asc" }],
      include: {
        group: true,
        subgroup: true,
        tests: { where: { personId, ...(sinceDate ? { date: { gte: sinceDate } } : {}) }, orderBy: { date: "desc" }, take: since ? 12 : LAST_MEASUREMENTS },
      },
    }),
    sinceDate
      ? prisma.bloodTest.findMany({ where: { personId, date: { lt: sinceDate } }, orderBy: [{ itemId: "asc" }, { date: "desc" }], distinct: ["itemId"] })
      : Promise.resolve([]),
  ]);
  const prev = new Map(before.map((t) => [t.itemId, t]));
  const lines: string[] = [];
  let measured = 0;
  let lastGroup = "";
  for (const it of items) {
    if (!it.tests.length) continue;
    measured++;
    const g = [it.group?.name, it.subgroup?.name].filter(Boolean).join(" › ");
    if (g !== lastGroup) {
      lines.push(`\n## ${g || "Άλλα"}`);
      lastGroup = g;
    }
    const name = it.name.replace(/\s*\n\s*/g, " / ").trim();
    const range = it.valueRange ? ` (όρια: ${it.valueRange})` : "";
    const vals = it.tests
      .map((t) => {
        const r = evaluate(t.value, it.min, it.max, it.condition);
        return `${greek(t.date)}: ${t.value}${r.out ? ` [ΕΚΤΟΣ ΟΡΙΩΝ${r.pct != null ? " " + formatPct(r.pct) : ""}]` : ""}`;
      })
      .join(" | ");
    const p = prev.get(it.id);
    lines.push(`- ${name}${range}: ${vals}${p ? ` | πριν την περίοδο ${greek(p.date)}: ${p.value}` : ""}`);
  }

  // 3. weight: the lowest of each day (as everywhere in the app) and the change over the period
  let weight = "";
  let weightDays = 0;
  if (person?.height) {
    const from = since ?? athensDay(new Date(Date.now() - 365 * 86400000)); // the first report looks at the last year
    const [rows, base] = await Promise.all([
      prisma.weight.findMany({ where: { height: person.height, date: { gte: new Date(from) } }, orderBy: { date: "asc" } }),
      prisma.weight.findMany({ where: { height: person.height, date: { lt: new Date(from) } }, orderBy: [{ date: "desc" }, { weight: "asc" }], take: 1 }),
    ]);
    const perDay = new Map<string, number>();
    for (const r of rows) {
      const k = r.date.toISOString().slice(0, 10);
      perDay.set(k, Math.min(perDay.get(k) ?? Infinity, r.weight));
    }
    const pts = [...perDay].map(([date, w]) => ({ date, weight: w }));
    weightDays = pts.length;
    if (pts.length) {
      const start = base[0] ? { date: base[0].date.toISOString().slice(0, 10), weight: base[0].weight } : pts[0];
      const end = pts[pts.length - 1];
      const days = Math.max(1, (Date.parse(end.date) - Date.parse(start.date)) / 86400000);
      const change = end.weight - start.weight;
      const ws = pts.map((p) => p.weight);
      const shown = pts.length <= 40 ? pts.map((p) => ({ date: p.date, value: p.weight })) : aggregate(pts, "week");
      weight = [
        `Αρχή (${base[0] ? "τελευταία μέτρηση πριν την περίοδο" : "πρώτη μέτρηση της περιόδου"}) ${greek(new Date(start.date))}: ${start.weight} kg`,
        `Τέλος (πιο πρόσφατη) ${greek(new Date(end.date))}: ${end.weight} kg`,
        `Μεταβολή: ${change > 0 ? "+" : ""}${change.toFixed(1)} kg σε ${Math.round(days)} ημέρες (μέσος ρυθμός ${((change / days) * 7).toFixed(2)} kg ανά εβδομάδα)`,
        `Ελάχιστο ${Math.min(...ws)} kg, μέγιστο ${Math.max(...ws)} kg, ${pts.length} ημέρες με μέτρηση`,
        `Μετρήσεις${pts.length <= 40 ? "" : " (μέσος όρος ανά εβδομάδα)"}: ${shown.map((p) => `${greek(new Date(p.date))}: ${p.value}`).join(" | ")}`,
      ].join("\n");
    }
  }

  const empty = !exams.length && !measured && !weightDays;
  if (since && empty)
    return { error: `Δεν υπάρχουν νέα δεδομένα (εξετάσεις, αιματολογικά ή βάρος) από ${greek(sinceDate!)}, την ημερομηνία της προηγούμενης αναφοράς.` };
  if (!history && empty)
    return { error: "Δεν υπάρχουν δεδομένα: το Ιστορικό είναι κενό και δεν υπάρχουν εξετάσεις, μετρήσεις αίματος ή βάρους για αυτό το πρόσωπο." };

  const period = since
    ? `από ${greek(sinceDate!)} (ημερομηνία της προηγούμενης αναφοράς) έως ${greek(new Date(today))}`
    : `πρώτη αναφορά: τα πιο πρόσφατα στοιχεία (έως 15 εξετάσεις, ${LAST_MEASUREMENTS} τελευταίες μετρήσεις αίματος ανά εξέταση, βάρος του τελευταίου έτους), έως ${greek(new Date(today))}`;
  return { history, exams: examBlocks.join("\n\n"), blood: lines.join("\n").trim(), weight, period, since };
}

// The message sent to Claude: the Ιστορικό and what is new since the previous report (exams, blood tests, weight change).
export async function buildReportPrompt(personId: number): Promise<{ user: string; since: string | null } | { error: string }> {
  const input = await buildInput(personId);
  if ("error" in input) return input;
  const user = `Σημερινή ημερομηνία: ${athensDay(new Date())}
Περίοδος της αναφοράς: ${input.period}

# Ιστορικό υγείας (ελεύθερο κείμενο, γενικό πλαίσιο)
${input.history || "(κενό)"}

# 1. Νέες εξετάσεις της περιόδου (Εξετάσεις: γνωμάτευση, ανάλυση, φάρμακα)
${input.exams || "(καμία νέα εξέταση)"}

# 2. Αιματολογικές εξετάσεις της περιόδου (πρώτη η πιο πρόσφατη μέτρηση)
${input.blood || "(καμία μέτρηση)"}

# 3. Μεταβολή βάρους
${input.weight || "(καμία μέτρηση βάρους)"}`;
  return { user, since: input.since };
}

// Asks Claude for a health report (sanitized HTML) about what is new since the previous report.
export async function generateHealthReport(personId: number): Promise<ReportResult> {
  const prompt = await buildReportPrompt(personId);
  if ("error" in prompt) return prompt;
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Λείπει το ANTHROPIC_API_KEY (.env και Vercel → Environment Variables)." };
  const user = prompt.user;

  const client = new Anthropic();
  try {
    const stream = client.beta.messages.stream({
      model: REPORT_MODEL,
      max_tokens: 12000,
      output_config: { effort: "low" }, // keeps the request within the serverless time limit
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") return { error: "Το μοντέλο αρνήθηκε να παραγάγει την αναφορά (έλεγχοι ασφαλείας). Δοκίμασε ξανά." };
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
    const { html, summary } = splitReport(text);
    if (!html.replace(/<[^>]*>|\s/g, "")) return { error: "Το μοντέλο δεν επέστρεψε κείμενο. Δοκίμασε ξανά." };
    if (msg.stop_reason === "max_tokens") return { html: html + "<p><i>(Η αναφορά κόπηκε επειδή έφτασε το μέγιστο μήκος.)</i></p>", summary };
    return { html, summary };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { error: "Μη έγκυρο ANTHROPIC_API_KEY." };
    if (e instanceof Anthropic.RateLimitError) return { error: "Το όριο χρήσης του API ξεπεράστηκε προσωρινά. Δοκίμασε ξανά σε λίγο." };
    if (e instanceof Anthropic.APIError) return { error: `Σφάλμα του Claude API (${e.status}): ${e.message}` };
    return { error: "Αποτυχία σύνδεσης με το Claude API." };
  }
}

// Saves a generated report with the next α/α of the person and adds its summary at the end of the Ιστορικό, in one transaction
// (retries once if two requests race for the same α/α). Returns the id of the report.
export async function saveReport(personId: number, r: { html: string; summary: string | null }): Promise<{ id: number; historyUpdated: boolean }> {
  for (let attempt = 0; ; attempt++) {
    const last = await prisma.healthReport.aggregate({ where: { personId }, _max: { seq: true } });
    const seq = (last._max.seq ?? 0) + 1;
    try {
      const history = await prisma.personHistory.findUnique({ where: { personId } });
      const now = new Date();
      const [rep] = await prisma.$transaction([
        prisma.healthReport.create({ data: { personId, seq, html: r.html, model: REPORT_MODEL, createdAt: now }, select: { id: true } }),
        ...(r.summary
          ? [
              prisma.personHistory.upsert({
                where: { personId },
                create: { personId, html: addSummaryToHistory("", seq, now, r.summary) },
                update: { html: addSummaryToHistory(history?.html ?? "", seq, now, r.summary) },
              }),
            ]
          : []),
      ]);
      return { id: rep.id, historyUpdated: !!r.summary };
    } catch (e) {
      if (attempt) throw e;
    }
  }
}
