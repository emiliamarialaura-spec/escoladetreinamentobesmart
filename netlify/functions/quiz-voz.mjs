// Quiz por voz: avalia a resposta falada de uma questão comparando com o gabarito cadastrado.
// O comercial nunca recebe o gabarito antes de responder. A nota final continua no submit_quiz da Escola.
import { configurado, usuarioDoToken, sb } from "../lib/ranking-core.mjs";

const GEMINI = process.env.GEMINI_API_KEY || "";
const MODELOS = [process.env.GEMINI_MODEL, "gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-flash-latest"].filter(Boolean);
const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const semTravessao = (s) => String(s || "").replace(/\s*[—–]\s*/g, ", ").trim();

async function julgar({ pergunta, caso, alternativas, certa, explicacao, fala, nome }) {
  const prompt = `Você corrige uma avaliação oral de um treinamento comercial. O participante ouviu a pergunta SEM as alternativas e respondeu falando. A fala foi transcrita automaticamente e pode ter erros de transcrição.

${caso ? `Caso: ${caso}\n` : ""}Pergunta: ${pergunta}
Alternativas cadastradas (o participante não viu): ${alternativas.map((a, i) => `${i + 1}) ${a}`).join(" | ")}
Resposta correta: ${certa}
${explicacao ? `Explicação do gabarito: ${explicacao}\n` : ""}
Fala do participante (transcrita): "${fala}"

Regras:
- Considere CORRETA se a fala expressa a mesma ideia central da resposta correta, mesmo com outras palavras, ordem diferente ou erros de transcrição.
- Considere INCORRETA se a fala corresponde a outra alternativa, se contradiz a resposta correta, se é vaga demais ou se não responde.
- Escreva um comentário curto (no máximo 2 frases), em português do Brasil, falando direto com ${nome}, para ser lido em voz alta. Não use travessão. Se errou, diga qual era a resposta certa e o porquê em poucas palavras.

Responda só em JSON: {"correta": true ou false, "comentario": "..."}`;
  let ultimoErro = "";
  const fim = Date.now() + 8500; // a função do Netlify tem 10 segundos
  for (const modelo of MODELOS) {
    const resta = fim - Date.now();
    if (resta < 1500) break;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), Math.min(resta, 6000));
    let r;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": GEMINI },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 300, responseMimeType: "application/json" } }),
      });
    } catch (e) { ultimoErro = `${modelo}: demorou`; continue; } finally { clearTimeout(t); }
    if ([400, 404, 429, 500, 503].includes(r.status)) { ultimoErro = `${modelo}: ${r.status}`; continue; }
    if (!r.ok) throw new Error("A IA não respondeu (" + r.status + ").");
    const d = await r.json();
    const txt = (((d.candidates || [])[0] || {}).content || {}).parts?.map((p) => p.text).join("") || "";
    const j = JSON.parse(txt.replace(/^```json|```$/g, "").trim());
    return { correta: !!j.correta, comentario: semTravessao(j.comentario) };
  }
  throw new Error("A IA está ocupada agora. Espere alguns segundos e tente de novo. (" + ultimoErro + ")");
}

export default async (req) => {
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  if (!configurado()) return resp(500, { erro: "Falta configurar a chave SUPABASE_SECRET_KEY no Netlify." });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token && (await usuarioDoToken(token));
  if (!user || !user.id) return resp(401, { erro: "Sessão expirada. Entre de novo na Escola." });
  const b = await req.json().catch(() => ({}));
  if (b.teste) { // conferência da chave pela administração, sem criar tentativa
    const [pf] = await sb(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role`);
    if (!pf || pf.role !== "admin") return resp(403, { erro: "Só a administração." });
    if (!GEMINI) return resp(500, { erro: "Falta configurar a chave GEMINI_API_KEY no Netlify." });
    try { return resp(200, await julgar({ pergunta: "Quais são as etapas do Kanban de leads?", alternativas: ["Prospecção, venda e pausado", "Contato, proposta e fechamento"], certa: "Prospecção, venda e pausado", fala: "é prospecção, depois a venda e tem o pausado", nome: "Maria" })); }
    catch (e) { return resp(500, { erro: e.message }); }
  }
  const { attempt_id, question_id } = b;
  const fala = String(b.fala || "").slice(0, 2000).trim();
  const segundos = Math.max(0, Math.min(3600, Math.round(+b.segundos || 0)));
  const saidas = Math.max(0, Math.min(99, Math.round(+b.saidas || 0)));
  const esgotou = !!b.esgotou;
  try {
    const [att] = await sb(`quiz_attempts?id=eq.${encodeURIComponent(attempt_id)}&select=id,user_id,quiz_id,question_ids,finished_at`);
    if (!att || att.user_id !== user.id) return resp(403, { erro: "Tentativa não encontrada." });
    if (att.finished_at) return resp(409, { erro: "Esta tentativa já foi enviada." });
    if (Array.isArray(att.question_ids) && !att.question_ids.map(String).includes(String(question_id))) return resp(400, { erro: "Questão fora desta tentativa." });
    const [[q], ops, [perfil]] = await Promise.all([
      sb(`questions?id=eq.${encodeURIComponent(question_id)}&select=id,prompt,case_text,explanation`),
      sb(`options?question_id=eq.${encodeURIComponent(question_id)}&select=id,text,is_correct&order=sort`),
      sb(`profiles?id=eq.${encodeURIComponent(user.id)}&select=full_name`),
    ]);
    const certa = ops.find((o) => o.is_correct), errada = ops.find((o) => !o.is_correct);
    if (!q || !certa) return resp(400, { erro: "Questão sem gabarito cadastrado." });
    const nome = String((perfil && perfil.full_name) || "").split(" ")[0] || "você";
    let resultado;
    if (esgotou || !fala) {
      resultado = { correta: false, comentario: semTravessao(`${esgotou ? "Tempo esgotado." : "Não ouvi sua resposta."} A resposta certa era: ${certa.text}.`) };
    } else {
      if (!GEMINI) return resp(500, { erro: "Falta configurar a chave GEMINI_API_KEY no Netlify." });
      resultado = await julgar({ pergunta: q.prompt, caso: q.case_text, alternativas: ops.map((o) => o.text), certa: certa.text, explicacao: q.explanation, fala, nome });
    }
    const alerta = esgotou || segundos > 120 ? "possivel_consulta" : segundos > 60 ? "demorou" : null;
    await sb("quiz_voz", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({
      attempt_id: att.id, quiz_id: att.quiz_id, user_id: user.id, question_id: q.id, transcricao: fala, correta: resultado.correta,
      segundos, saidas_tela: saidas, alerta }) }).catch((e) => console.error("quiz_voz:", e.message));
    // A opção enviada ao submit_quiz: a certa se acertou, uma errada se errou. A nota final segue a regra do quiz.
    return resp(200, { correta: resultado.correta, comentario: resultado.comentario, option_id: resultado.correta ? certa.id : (errada || {}).id || null });
  } catch (e) {
    return resp(500, { erro: e.message });
  }
};

export const config = { path: "/api/quiz-voz/avaliar" };
