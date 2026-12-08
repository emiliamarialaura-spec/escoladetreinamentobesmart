// Botão "Buscar agora" do admin do Ranking. Só funciona para quem é admin na Escola.
import { configurado, usuarioDoToken, sb, buscarEPublicar } from "../lib/ranking-core.mjs";

const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

export default async (req) => {
  if (req.method !== "POST") return resp(405, { erro: "Use POST." });
  if (!configurado()) return resp(500, { erro: "Falta configurar a chave SUPABASE_SECRET_KEY no Netlify." });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token && (await usuarioDoToken(token));
  if (!user || !user.id) return resp(401, { erro: "Sessão expirada. Entre de novo na Escola." });
  const perfil = await sb(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role`);
  if (!perfil[0] || perfil[0].role !== "admin") return resp(403, { erro: "Só a administração pode buscar a planilha." });
  try { return resp(200, { busca: await buscarEPublicar() }); }
  catch (e) { return resp(500, { erro: e.message }); }
};

export const config = { path: "/api/ranking/buscar" };
