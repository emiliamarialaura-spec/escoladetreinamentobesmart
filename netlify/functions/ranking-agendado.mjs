// Atualização automática do ranking: roda a cada 10 minutos e só busca a planilha
// quando passou um horário de atualização (dias úteis, horário de Brasília) e a base ainda não entrou.
import { configurado, precisaAtualizar, buscarEPublicar } from "../lib/ranking-core.mjs";

export default async () => {
  if (!configurado()) { console.log("SUPABASE_SECRET_KEY não configurada"); return; }
  try {
    if (await precisaAtualizar()) console.log("ranking:", (await buscarEPublicar()).msg);
  } catch (e) { console.error("ranking:", e.message); }
};

export const config = { schedule: "*/10 * * * *" };
