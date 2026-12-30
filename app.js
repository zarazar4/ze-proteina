"use strict";
const $ = (s, e = document) => e.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const real = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dia = s => new Date(s + "T12:00:00");
const soma = (s, n) => { const d = dia(s); d.setDate(d.getDate() + n); return iso(d); };
const hoje = () => iso(new Date());
const br = s => s.split("-").reverse().slice(0, 2).join("/");
const SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const SLOT = { c: "Café da manhã", p1: "Almoço", l: "Lanche", p2: "Jantar" };
const RES = [["ovo","Ovo"],["leite","Leite"],["gluten","Glúten"],["peixe","Peixe"],["soja","Soja"],["amendoim","Amendoim"],["porco","Porco"],["carne","Não como carne"]];
const SAUDE = [["gravida","Grávida ou amamentando"],["diabetes","Diabetes"],["rim","Doença nos rins"],["ta","Transtorno alimentar"],["outra","Dieta por ordem médica"]];
const CHAVE = "ze-proteina-1";
const VAZIO = { perfil: null, plano: null, comeu: {}, precos: {}, comprou: {}, casa: [], loja: null, mus: {}, treinos: {}, diario: {}, final: {} };
let S = structuredClone(VAZIO), aba = "hoje", passo = 0, P = null, diaSel = null, exSel = null, fimTimer = 0, relogio = null;
try { S = { ...S, ...JSON.parse(localStorage.getItem(CHAVE) || "{}") }; } catch { }
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch { avisar("Não consegui salvar. O navegador está sem espaço ou no modo anônimo."); } }
let tAviso; function avisar(t) { const e = $("#aviso"); e.textContent = t; e.classList.add("v"); clearTimeout(tAviso); tAviso = setTimeout(() => e.classList.remove("v"), 2800); }
const zé = () => S.perfil?.mascote === "bro" ? "bro" : "ze";
const bloqueado = () => !S.perfil || S.perfil.idade < 18 || S.perfil.saude.length > 0;
const btn = (a, t, c = "", x = "") => `<button type="button" data-a="${a}" class="${c}" ${x}>${t}</button>`;
const chip = (a, v, t, on) => btn(a, esc(t), "chip", `data-v="${esc(v)}" aria-pressed="${!!on}"`);

/* ---------- comida ---------- */
const receita = id => R.find(r => r.id === id);
/* CEP -> cidade coletada e lojas que o mercado indica para aquela faixa */
function regiao() {
  const b = regiaoSite(), ms = Object.entries(S.mus || {}); if (!ms.length) return b;
  const x = Object.fromEntries(ms.map(([n, p]) => ["muse:" + n, { nome: n, p, muse: true }]));
  return { nome: b?.nome || "", exata: b ? b.exata : true, c: { data: b?.c.data || hoje(), lojas: { ...b?.c.lojas, ...x } }, ids: [...(b?.ids || []), ...Object.keys(x)] };
}
function regiaoSite() {
  const f = S.perfil.cep.replace(/\D/g, "").slice(0, 3);
  for (const [nome, c] of Object.entries(CID)) {
    const fs = Object.keys(c.faixas); if (!fs.length) continue;
    if (c.faixas[f]) return { nome, c, ids: c.faixas[f], exata: true };
    if (+f >= CID_LIM[nome][0] && +f <= CID_LIM[nome][1]) { const p = fs.sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0]; return { nome, c, ids: c.faixas[p], exata: false }; }
  }
  return null;
}
const meio = a => a.sort((x, y) => x[0] / x[1] - y[0] / y[1])[Math.floor(a.length / 2)];
/* Ordem: preço que a pessoa informou > loja escolhida > outra loja da cidade > referência de outra cidade */
let memo = {}, memoCh = "";
function info(k, loja = S.loja) {
  const m = S.precos[k]; if (m && (m.id == null || m.id === loja)) return { p: m.p, t: m.t || A[k][2], fonte: "meu", loja: m.loja, data: m.data };
  const ch = S.perfil.cep; if (ch !== memoCh) { memo = {}; memoCh = ch; }
  return memo[loja + k] ??= (() => {
    const r = regiao(), x = r?.c.lojas[loja]?.p[k];
    if (x) return { p: x[0], t: x[1], prod: x[2], solto: !!x[3], fonte: "loja" };
    const o = r && meio(Object.values(r.c.lojas).filter(l => l.p[k]).map(l => l.p[k]));
    if (o) return { p: o[0], t: o[1], prod: o[2], solto: !!o[3], fonte: "cidade" };
    return { p: 0, t: A[k][2], fonte: "fora" };
  })();
}
const semPreco = m => Object.keys(m).filter(k => !S.casa.includes(k) && info(k).fonte === "fora");
const preco = k => info(k).p, pac = k => info(k).t;
function comparar(m) { const r = regiao(); return r ? r.ids.map(id => ({ id, nome: r.c.lojas[id].nome, tot: caixa(m, id), tem: Object.keys(m).filter(k => !S.casa.includes(k) && ["loja", "meu"].includes(info(k, id).fonte)).length })).map(x => ({ ...x, fora: Object.keys(m).filter(k => !S.casa.includes(k)).length - x.tem })).sort((a, b) => a.tot + a.fora * 4 - b.tot - b.fora * 4) : []; }
const ingr = r => Object.entries(r.ing).map(([k, q]) => {
  if (k === "oleo" && S.perfil.evita.includes("soja")) k = "girassol";
  const v = q * S.perfil.porcao; return [k, A[k][1] === "un" ? Math.max(1, Math.round(v)) : Math.round(v)];
});
const permitida = r => ingr(r).every(([k]) => !A[k][6].split(" ").some(e => e && S.perfil.evita.includes(e)) &&
  !S.perfil.naoGosto.some(n => A[k][0].toLowerCase().includes(n) || (n.length > 3 && n.replace(/s$/, "") && A[k][0].toLowerCase().includes(n.replace(/s$/, "")))));
const slots = () => S.perfil.lanche ? ["c", "p1", "l", "p2"] : ["c", "p1", "p2"];
const opcoes = s => R.filter(r => r.t === s[0] && permitida(r));
function nutri(r) { let kcal = 0, prot = 0, custo = 0; for (const [k, q] of ingr(r)) { const a = A[k], f = a[1] === "un" ? q : q / 100; kcal += a[4] * f; prot += a[5] * f; custo += preco(k) * q / pac(k); } return { kcal, prot, custo }; }
function lista(dias) { const m = {}; for (const d of dias) for (const s in d) for (const [k, q] of ingr(receita(d[s]))) m[k] = (m[k] || 0) + q; return m; }
const pacotes = (k, q, l) => Math.ceil(q / info(k, l).t - 1e-9);
const caixa = (m, l = S.loja) => Object.entries(m).reduce((t, [k, q]) => S.casa.includes(k) ? t : t + pacotes(k, q, l) * info(k, l).p, 0);
const sorte = a => a[Math.floor(Math.random() * a.length)];
const mistura = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
function gerar() {
  const r = regiao(), ss = slots(), op = { c: opcoes("c"), p: opcoes("p"), l: opcoes("l") };
  if (ss.some(s => !op[s[0]].length)) { avisar("Com essas restrições não sobrou receita. Revise o que você evita."); return false; }
  // Onde há preço da cidade, evita receita com item que nenhuma loja de lá mostra
  if (r) for (const t in op) { const x = op[t].filter(y => ingr(y).every(([k]) => k === "alho" || S.casa.includes(k) || info(k).fonte !== "fora")); if (x.length >= 2) op[t] = x; }
  const pr = Object.fromEntries(R.filter(permitida).map(x => [x.id, nutri(x).prot])), orc = S.perfil.orcamento;
  const montar = g => [...Array(7).keys()].map(d => { const x = {}; for (const s of ss) x[s] = s === "p1" ? g.p[d % g.p.length].id : s === "p2" ? g.p[(d + 1) % g.p.length].id : s === "c" ? g.c[d % g.c.length].id : g.l[d % g.l.length].id; return x; });
  const avaliar = (g, loja) => {
    const dias = montar(g), m = lista(dias), custo = r ? caixa(m, loja) : Object.entries(m).reduce((t, [k, q]) => t + Math.ceil(q / A[k][2]) * A[k][3], 0), prot = dias.reduce((t, d) => t + Object.values(d).reduce((a, id) => a + pr[id], 0), 0) / 7;
    const falta = r ? Object.keys(m).filter(k => !S.casa.includes(k) && !["loja", "meu"].includes(info(k, loja).fonte)).length : 0;
    return { dias, loja, n: prot * .5 + Math.min(g.p.length, 5) * 4 + (g.c.length + g.l.length) * 1.5 - Math.max(0, custo - orc) * 6 - custo * .05 - falta * 4 };
  };
  let melhor = null;
  for (const loja of r ? r.ids : [null]) for (let v = 0; v < 6; v++) {
    let g = { c: mistura(op.c).slice(0, 2), l: mistura(op.l).slice(0, 2), p: mistura(op.p).slice(0, 4) }, at = avaliar(g, loja);
    for (let i = 0; i < 160; i++) {
      const t = sorte(["c", "l", "p", "p"]), a = [...g[t]], z = Math.random(), livre = op[t].filter(x => !a.includes(x)), [min, max] = t === "p" ? [2, 6] : [1, 3];
      if (z < .25 && a.length > min) a.splice(Math.floor(Math.random() * a.length), 1); else if (!livre.length) continue;
      else if (z < .45 && a.length < max) a.push(sorte(livre)); else a[Math.floor(Math.random() * a.length)] = sorte(livre);
      const n = { ...g, [t]: a }, x = avaliar(n, loja); if (x.n >= at.n) { g = n; at = x; }
    }
    if (!melhor || at.n > melhor.n) melhor = at;
  }
  S.plano = { inicio: hoje(), dias: melhor.dias }; S.loja = r ? comparar(lista(melhor.dias))[0].id : null; S.comprou = {}; diaSel = 0; salvar(); return true;
}
const idxHoje = () => S.plano ? Math.round((dia(hoje()) - dia(S.plano.inicio)) / 864e5) : -1;
const doDia = i => S.plano?.dias[i];
const qtd = (k, q) => A[k][1] === "un" ? q + " un." : q >= 1000 ? (q / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + (A[k][1] === "g" ? " kg" : " L") : q + " " + A[k][1];
const tam = k => A[k][1] === "un" ? (pac(k) > 1 ? "com " + pac(k) : "unidade") : qtd(k, pac(k));

function comprar(k, q) {
  const x = info(k), n = pacotes(k, q); if (!x.solto) return `${n} × ${tam(k)}`;
  const g = Math.round(n * x.t * (PESO[k] || 1)); return `Cerca de ${g >= 1000 ? (g / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " kg" : g + " g"}`;
}
const lojaNome = () => regiao()?.c.lojas[S.loja]?.nome || "";
const custoTxt = r => ingr(r).some(([k]) => !S.casa.includes(k) && info(k).fonte === "fora") ? "sem preço completo" : real(nutri(r).custo);

/* ---------- treino ---------- */
const diasTreino = () => [...S.perfil.dias].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
const divisao = () => DIVISAO[S.perfil.dias.length];
const planejado = d => { const i = diasTreino().indexOf(dia(d).getDay()); return i < 0 ? null : divisao()[i]; };
const fez = d => !!S.treinos[d]?.fim;
function sequencia(ate = hoje()) { let n = 0; for (let d = ate; d >= S.perfil.inicio; d = soma(d, -1)) { if (fez(d)) n++; else if (planejado(d) && d !== hoje()) break; } return n; }
function recorde() { let m = 0, n = 0; for (let d = S.perfil.inicio; d <= hoje(); d = soma(d, 1)) { if (fez(d)) m = Math.max(m, ++n); else if (planejado(d) && d !== hoje()) n = 0; } return m; }
function faltou() { for (let d = soma(hoje(), -1); d >= S.perfil.inicio; d = soma(d, -1)) { if (fez(d)) return false; if (planejado(d)) return true; } return false; }
function ultima(ex, antes) { for (const d of Object.keys(S.treinos).sort().reverse()) if (d < antes && S.treinos[d].series?.[ex]?.some(s => s.ok)) return S.treinos[d].series[ex]; return null; }
const treinoHoje = () => S.treinos[hoje()]?.tipo || planejado(hoje());

/* ---------- telas ---------- */
const ICO = {
  hoje: '<path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5"/>', comida: '<path d="M4 8h16l-2 12H6zM8 8l3-5M16 8l-3-5"/>', treino: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>',
  evolucao: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>', teste: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>'
};
const ABAS = { hoje: "Hoje", comida: "Comida", treino: "Treino", evolucao: "Evolução", teste: "Teste" };
function render(topo) {
  const y = scrollY, n = $("#abas");
  if (!S.perfil || P) { n.hidden = true; $("#tela").innerHTML = inicio(); }
  else {
    n.hidden = false; n.innerHTML = Object.entries(ABAS).map(([k, t]) => `<button type="button" data-a="aba" data-v="${k}" ${k === aba ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>${t}</button>`).join("");
    $("#tela").innerHTML = ({ hoje: tHoje, comida: tComida, treino: tTreino, evolucao: tEvo, teste: tTeste })[aba]();
  }
  scrollTo(0, topo ? 0 : y);
}
function inicio() {
  const cab = `<div class="lin"><img class="ze" src="img/${P?.mascote === "bro" ? "bro" : "ze"}.webp" alt="Zé Proteína"><div><p class="rot">Passo ${passo + 1} de 3</p><h1>${["Oi! Eu sou o Zé Proteína", "O que cabe no bolso?", "Quando você treina?"][passo]}</h1></div></div>`;
  let c = "";
  if (!P) P = { nome: "", idade: "", saude: [], cuidado: false, mascote: "ze", cep: "", cidade: "", orcamento: 150, lanche: true, porcao: 1, evita: [], naoGosto: [], dias: [1, 3, 5], hor: { c: "07:30", p1: "12:30", l: "16:00", p2: "19:30" }, inicio: hoje() };
  if (passo === 0) c = `<p>Te ajudo a comer bem para treinar gastando pouco.</p><div class="c">
    <label for="f-nome">Como te chamo?</label><input id="f-nome" maxlength="30" autocomplete="given-name" value="${esc(P.nome)}">
    <label for="f-idade">Idade</label><input id="f-idade" type="number" inputmode="numeric" min="10" max="110" value="${esc(P.idade)}">
    <label>Escolha seu Zé</label><div class="chips">${chip("masc", "ze", "Guerreirinho", P.mascote === "ze")}${chip("masc", "bro", "Brócolis", P.mascote === "bro")}</div></div>
    <div class="c"><h3>Algum destes é o seu caso?</h3><p class="s">Fica só neste celular. Se marcar algum, o app não sugere cardápio.</p><div class="chips">${SAUDE.map(([k, t]) => chip("saude", k, t, P.saude.includes(k))).join("")}</div>
    <h3>E para treinar?</h3><div class="chips">${chip("cuidado", "1", "Tenho dor, lesão ou problema no coração", P.cuidado)}</div></div>`;
  if (passo === 1) c = `<div class="c"><label for="f-cep">Seu CEP</label><input id="f-cep" inputmode="numeric" maxlength="9" placeholder="00000-000" value="${esc(P.cep)}"><p class="s">Usamos o serviço ViaCEP só para achar sua cidade.</p>
    <label for="f-orc">Quanto pode gastar por semana com comida?</label><input id="f-orc" type="number" inputmode="decimal" min="30" max="2000" value="${esc(P.orcamento)}"><p class="s">Valor em reais, para uma pessoa.</p>
    <label>Tamanho do prato</label><div class="chips">${[[.8, "Pequeno"], [1, "Normal"], [1.3, "Reforçado"]].map(([v, t]) => chip("porcao", v, t, P.porcao === v)).join("")}</div>
    <label>Lanche da tarde</label><div class="chips">${chip("lanche", "1", "Quero lanche", P.lanche)}</div></div>
    <div class="c"><h3>Alergia ou o que você evita</h3><div class="chips">${RES.map(([k, t]) => chip("evita", k, t, P.evita.includes(k))).join("")}</div><p class="s"><b>Tem alergia?</b> O app olha só o ingrediente principal. Leia sempre o rótulo.</p>
    <label for="f-nao">Não gosto de</label><input id="f-nao" placeholder="Ex.: repolho, sardinha" value="${esc(P.naoGosto.join(", "))}"><p class="s">Tem alergia? Confira sempre o rótulo. O app pode errar.</p></div>`;
  if (passo === 2) c = `<div class="c"><h3>Dias de treino</h3><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map(d => chip("dtreino", d, SEM[d], P.dias.includes(d))).join("")}</div>
    <p class="s">Os treinos são modelos gerais. Peça ajuda a um profissional da academia para acertar a técnica.</p></div>
    <div class="c"><h3>Horário das refeições</h3>${Object.entries(SLOT).filter(([k]) => k !== "l" || P.lanche).map(([k, t]) => `<label for="h-${k}">${t}</label><input type="time" id="h-${k}" value="${P.hor[k]}">`).join("")}</div>
    <div class="c cre"><h3>Antes de começar</h3><p>As sugestões são gerais, vieram de receitas montadas com ajuda de IA e podem ter erros. Não substituem nutricionista, médico ou educador físico.</p></div>`;
  return cab + c + `<div class="lin">${passo || S.perfil ? btn("volta", passo ? "Voltar" : "Cancelar", "vaz") : ""}${btn("segue", passo === 2 ? "Entendi, começar" : "Continuar", "cresce")}</div>`;
}
function lerForm() {
  const v = i => $("#" + i)?.value.trim();
  if (passo === 0) { P.nome = v("f-nome"); P.idade = parseInt(v("f-idade")) || ""; }
  if (passo === 1) { P.cep = v("f-cep"); P.orcamento = parseFloat(v("f-orc")) || 0; P.naoGosto = v("f-nao").toLowerCase().split(",").map(x => x.trim()).filter(x => x.length > 1); }
  if (passo === 2) for (const k in SLOT) if ($("#h-" + k)?.value) P.hor[k] = $("#h-" + k).value;
}
function tHoje() {
  const h = hoje(), i = idxHoje(), d = bloqueado() ? null : doDia(i), ti = planejado(h), seq = sequencia(), feito = fez(h);
  const fala = feito ? sorteDia(FALAS.feito) : faltou() ? FALAS.faltou[0] : ti ? sorteDia(FALAS.antes) : sorteDia(FALAS.folga);
  const prox = d && slots().find(s => !S.comeu[h]?.[s]), r = prox && receita(d[prox]);
  let com = "";
  if (bloqueado()) com = cuidadoComida();
  else if (!d) com = `<div class="c"><h2>Sua comida da semana</h2><p>${S.plano ? "Sua semana terminou. Bora montar a próxima?" : "Monto 7 dias que cabem em " + real(S.perfil.orcamento) + "."}</p>${btn("gerar", "Montar minha semana", "larg")}</div>`;
  else if (r) { const n = nutri(r); com = `<section class="c"><p class="rot">${SLOT[prox]}, ${S.perfil.hor[prox]}</p><h2>${r.nome}</h2><p class="s num">Cerca de ${Math.round(n.prot)} g de proteína e ${custoTxt(r)}</p><div class="lin wrap">${btn("comi", "Já comi", "", `data-v="${prox}"`)}${btn("ver", "Ver receita", "vaz", `data-v="${i}|${prox}"`)}</div></section>`; }
  else com = `<div class="c"><h2>Refeições do dia completas</h2><p>Mandou bem. Amanhã tem mais.</p></div>`;
  const seg = soma(h, -((dia(h).getDay() + 6) % 7));
  return `<p class="s">${dia(h).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p><h1>Bora, ${esc(S.perfil.nome)}!</h1>
  <div class="lin c"><img class="ze" src="img/${feito ? zé() + "-forte" : zé()}.webp" alt="Zé Proteína"><p class="fala">${fala}</p></div>${com}
  <section class="c"><p class="rot">Treino de hoje</p><h2>${feito ? T[S.treinos[h].tipo][0] + " concluído" : ti ? T[ti][0] : "Dia de folga"}</h2>${btn("aba", feito ? "Ver treino" : ti ? "Abrir treino" : "Treinar mesmo assim", feito || !ti ? "vaz" : "", 'data-v="treino"')}</section>
  <section class="c esc"><div class="lin"><b style="font-size:46px;line-height:1" class="num">${seq}</b><div><h3>${seq === 1 ? "treino seguido" : "treinos seguidos"}</h3><p class="s" style="margin:0">Recorde: ${recorde()}. Folga não quebra a sequência.</p></div></div>
  <div class="sem" style="margin-top:14px">${[...Array(7).keys()].map(k => { const x = soma(seg, k); return `<div class="${fez(x) ? "ok" : ""} ${x === h ? "hj" : ""}">${SEM[dia(x).getDay()]}<b aria-label="${fez(x) ? "feito" : planejado(x) ? "treino" : "folga"}">${fez(x) ? "✓" : planejado(x) ? "•" : "–"}</b></div>`; }).join("")}</div></section>
  <p class="s" style="text-align:center">${btn("editar", "Editar meus dados", "pre")}</p>`;
}
const sorteDia = a => a[dia(hoje()).getDate() % a.length];
const cuidadoComida = () => `<div class="c cre"><h2>Cardápio desligado</h2><p>Pelo que você marcou, o melhor é ter um cardápio feito por um nutricionista ou médico. O treino e a sequência continuam funcionando.</p></div>`;
function tComida() {
  let o = `<h1>Comida</h1>`;
  if (bloqueado()) return o + cuidadoComida();
  const i = idxHoje();
  if (!S.plano) return o + `<div class="c"><h2>7 dias que cabem no bolso</h2><p>Escolho receitas simples dentro de ${real(S.perfil.orcamento)} e faço a lista do mercado.</p>${btn("gerar", "Montar minha semana", "larg")}</div>`;
  if (diaSel == null) diaSel = Math.min(Math.max(i, 0), 6);
  const m = lista(S.plano.dias), tot = caixa(m), orc = S.perfil.orcamento, passou = tot > orc, d = doDia(diaSel), dt = soma(S.plano.inicio, diaSel);
  const soma7 = Object.values(d).reduce((t, id) => { const n = nutri(receita(id)); return { k: t.k + n.kcal, p: t.p + n.prot }; }, { k: 0, p: 0 });
  o += `${tOnde(m, tot, orc, passou)}
  ${i > 6 ? `<div class="c cre"><p>Esta semana já terminou.</p>${btn("gerar", "Montar a próxima")}</div>` : ""}
  <div class="sem">${S.plano.dias.map((_, k) => { const x = soma(S.plano.inicio, k); return btn("dia", `${SEM[dia(x).getDay()]}<b>${dia(x).getDate()}</b>`, "", `data-v="${k}" aria-pressed="${k === diaSel}"`); }).join("")}</div>
  <section class="c"><p class="s num">No dia: cerca de ${Math.round(soma7.p)} g de proteína e ${Math.round(soma7.k / 10) * 10} kcal</p>${slots().filter(s => d[s]).map(s => { const r = receita(d[s]), n = nutri(r), ok = S.comeu[dt]?.[s]; return `<div class="it lin ${ok ? "feito" : ""}">${dt <= hoje() ? btn("comi", "✓", "marca", `data-v="${s}" data-d="${dt}" aria-pressed="${!!ok}" aria-label="Marcar ${SLOT[s]}"`) : ""}<div class="cresce"><p class="rot">${SLOT[s]}</p><h3>${r.nome}</h3><p class="s num" style="margin:0">${Math.round(n.prot)} g de proteína, ${custoTxt(r)}</p></div>${btn("ver", "Ver", "vaz pq", `data-v="${diaSel}|${s}"`)}</div>`; }).join("")}</section>
  <section class="c"><h2>Lista do mercado</h2><p class="s">Toque no preço para corrigir com o do seu mercado.</p>
  ${Object.entries(m).sort((a, b) => S.casa.includes(a[0]) - S.casa.includes(b[0]) || A[a[0]][0].localeCompare(A[b[0]][0])).map(([k, q]) => { const casa = S.casa.includes(k), n = pacotes(k, q), pr = S.precos[k]; return `<div class="it lin ${S.comprou[k] || casa ? "feito" : ""}">${btn("comprei", "✓", "marca", `data-v="${k}" aria-pressed="${!!(S.comprou[k] || casa)}" ${casa ? "disabled" : ""} aria-label="Comprei ${A[k][0]}"`)}<div class="cresce"><h3>${A[k][0]}</h3><p class="s" style="margin:0">${casa ? "Tenho em casa" : `${comprar(k, q)}. Usa ${qtd(k, q)}`}${casa ? "" : "<br>" + origem(k)}</p></div>${btn("preco", casa ? "Mudar" : info(k).fonte === "fora" ? "Colocar" : real(n * preco(k)), "pre", `data-v="${k}"`)}</div>`; }).join("")}</section>
  <div class="lin wrap">${btn("mandar", "Enviar lista", "")}${btn("refazer", "Montar outra semana", "vaz")}</div>
  <p class="s" style="margin-top:14px">Sugestões gerais, montadas com ajuda de IA. Podem ter erros e não substituem nutricionista ou médico. Calorias e proteína são aproximadas.</p>`;
  return o;
}
function origem(k) {
  const x = info(k);
  if (x.fonte === "meu") return `${esc(x.loja || "Seu preço")}, ${br(x.data)}`;
  if (x.fonte === "loja") return esc(x.prod);
  return x.fonte === "cidade" ? `Falta nesta loja. Preço de outro mercado da cidade: ${esc(x.prod)}` : "Sem preço. Toque para colocar";
}
function tOnde(m, tot, orc, passou) {
  const r = regiao(), l = comparar(m), sel = l.find(x => x.id === S.loja) || l[0], n = Object.keys(m).filter(k => !S.casa.includes(k)).length, falta = semPreco(m), outros = Object.keys(m).filter(k => !S.casa.includes(k) && info(k).fonte === "cidade");
  const campo = `<section class="c"><label for="tenho">Quanto você tem para a compra da semana?</label><div class="lin"><input id="tenho" inputmode="decimal" value="${String(orc).replace(".", ",")}">${btn("achar", "Achar mercado", "")}</div></section>`;
  const muse = `<section class="c"><h2>Procurar em mais mercados</h2><p class="s">O Muse pesquisa no seu WhatsApp, com seu CEP. Depois é só colar a resposta aqui.</p>${btn("muse", "Pesquisar perto de mim", "vaz larg")}</section>`;
  if (!r) {
    const tem = n - falta.length;
    return `${campo}<section class="c cre"><h2>Ainda não tenho preços ${S.perfil.cidade ? "de " + esc(S.perfil.cidade) : "da sua região"}</h2><p>${tem ? `Você já colocou ${tem} de ${n} preços: ${real(tot)} até agora.` : "Não vou chutar valor. Pesquise com o Muse e o app soma para você."}</p>${btn("muse", "Pesquisar perto de mim", "larg")}</section>`;
  }
  const caro = Math.max(...l.filter(x => x.tem >= sel.tem).map(x => x.tot)), eco = caro - tot;
  return `${campo}<section class="c esc"><p class="rot">${l.length > 1 ? (sel === l[0] ? "Compre aqui" : "Você escolheu") : "Mercado perto de você"}</p><h2>${esc(sel.nome)}</h2><h1 class="num">${real(tot)}</h1><div class="barra ${passou ? "ruim" : ""}"><i style="width:${Math.min(100, tot / orc * 100)}%"></i></div>
    <p class="s">${passou ? `Faltam ${real(tot - orc)}. Foi a compra mais barata que achei para 7 dias.` : `Sobram ${real(orc - tot)} dos seus ${real(orc)}.`}${eco > 1 ? ` Você economiza ${real(eco)} em relação ao mercado mais caro da lista.` : ""}</p>
    ${outros.length ? `<p class="s">Não achei nesta loja: ${outros.map(k => A[k][0].toLowerCase()).join(", ")}. Somei o preço de outro mercado da cidade.</p>` : ""}${falta.length ? `<p class="s">Sem preço e fora da soma: ${falta.map(k => A[k][0].toLowerCase()).join(", ")}.</p>` : ""}
    <a class="mapa" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sel.nome + " perto de " + S.perfil.cep)}">Ver no mapa</a></section>
  ${l.length > 1 ? `<section class="c"><h2>Compare os mercados</h2><p class="s">Mesma lista em todos. Preços dos sites em ${br(r.c.data)}. No caixa pode mudar.${r.exata ? "" : " São as lojas da faixa de CEP mais próxima da sua."}</p>${l.map(x => `<div class="it lin"><div class="cresce"><h3>${esc(x.nome)}</h3><p class="s" style="margin:0">Tem ${x.tem} dos ${n} itens${r.c.lojas[x.id].muse ? ". Achado pelo Muse, confira" : ""}</p></div>${btn("loja", real(x.tot), "chip", `data-v="${x.id}" aria-pressed="${x.id === S.loja}" aria-label="Usar ${esc(x.nome)}"`)}</div>`).join("")}</section>` : `<p class="s">Preços do site em ${br(r.c.data)}. No caixa pode mudar.</p>`}${muse}`;
}
function pedidoMuse() {
  const m = lista(S.plano.dias), ks = Object.keys(m).filter(k => !S.casa.includes(k));
  return `Pesquise na internet o preço atual destes alimentos em supermercados perto do CEP ${S.perfil.cep}${S.perfil.cidade ? " (" + S.perfil.cidade + ")" : ""}.\n\nRegras:\n- Só use preço que você encontrou agora em site ou encarte dessa cidade.\n- Não invente e não estime. Se não achar, escreva NÃO ACHEI.\n- Procure em pelo menos 3 mercados e escolha a opção mais barata de cada um.\n- Responda uma linha por item e por mercado, exatamente assim:\nNome = preço ; tamanho ; mercado ; data\nExemplo: Arroz branco = 22,90 ; 5 kg ; Mercado Tal ; 30/12\n\nItens:\n${ks.map(k => `${A[k][0]} (tamanho parecido com ${A[k][1] === "un" ? (PESO[k] && k !== "ovo" && k !== "pao" ? "1 kg" : k === "pao" ? "400 g" : pac(k) + (pac(k) > 1 ? " unidades" : " unidade")) : tam(k)})`).join("\n")}\n\nNo fim, mande os links que você usou.`;
}
const limpo = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function lerTamanho(k, t) {
  const x = String(t || "").toLowerCase().replace(",", ".").match(/(\d+(?:\.\d+)?)?\s*(kg|quilo|g|gr|ml|l|litros?|un\w*|ovos|fatias|d[uú]zia)\b/); if (!x) return null;
  const v = parseFloat(x[1] || 1), u = x[2], g = /^(kg|quilo|l|litros?)$/.test(u) ? v * 1000 : /^(g|gr|ml)$/.test(u) ? v : null;
  if (A[k][1] !== "un") return g; if (g !== null) return PESO[k] ? Math.max(1, Math.floor(g / PESO[k])) : 1; return /^d/.test(u) ? v * 12 : v;
}
function lerMuse(txt) {
  const achou = [], nomes = Object.fromEntries(Object.keys(A).map(k => [limpo(A[k][0]), k]));
  for (const l of txt.split("\n")) {
    const i = l.indexOf("="); if (i < 0) continue; const k = nomes[limpo(l.slice(0, i))]; if (!k) continue;
    const [p, t, loja, data] = l.slice(i + 1).split(/[;|]/).map(x => x.replace(/[*_]/g, "").trim());
    const v = /ach/i.test(p) ? 0 : num((p.match(/\d[\d.]*(?:,\d+)?/) || [""])[0].replace(/\.(?=\d{3}(?:\D|$))/g, "")), tm = lerTamanho(k, t);
    if (v > 0 && v < 1000 && tm) achou.push({ k, p: v, t: tm, loja: (loja || "Mercado").slice(0, 40), data: hoje(), visto: (data || "").slice(0, 12) });
  }
  return achou;
}
function tTreino() {
  const h = hoje(), t = treinoHoje(), reg = S.treinos[h], op = [...new Set(divisao())];
  let o = `<h1>Treino</h1>${S.perfil.cuidado ? `<div class="c cre"><p>Você marcou dor, lesão ou problema no coração. Fale com um médico antes de treinar e avise o professor.</p></div>` : ""}<div class="chips">${op.map(k => chip("tipo", k, T[k][0], k === t)).join("")}</div>`;
  if (!t) return o + `<div class="c"><h2>Hoje é folga</h2><p>Quer treinar mesmo assim? Escolha um treino acima.</p></div>`;
  o += `<section class="c esc"><p class="rot">${reg?.fim ? "Concluído" : "Hoje"}</p><h2>${T[t][0]}</h2><p class="s">Aqueça por 5 minutos e faça a primeira série leve. Termine cada série sentindo que ainda sairiam 2 ou 3 repetições.</p></section>`;
  o += T[t][1].map(k => {
    const [n, g, ns, rp, de, dica, troca] = X[k], ant = ultima(k, h), at = reg?.series?.[k] || [], cardio = k === "est", N = Math.max(ns, at.length);
    return `<section class="c"><p class="rot">${g}</p><h2 style="margin:0">${n}</h2><p class="s">${cardio ? rp : `${ns} séries de ${rp}`}${ant ? `. Última vez: ${ant.filter(s => s.ok).map(s => cardio ? `${s.r} min` : `${s.kg || 0} kg × ${s.r}`).join(", ")}` : ""}</p>
    ${[...Array(N).keys()].map(i => { const s = at[i] || {}, a = ant?.[i] || {}; return `<div class="serie"><b>${i + 1}</b><input inputmode="decimal" aria-label="${cardio ? "Velocidade" : "Carga"}, série ${i + 1}" placeholder="${a.kg || (cardio ? "km/h" : "kg")}" data-ex="${k}" data-i="${i}" data-c="kg" value="${esc(s.kg)}"><input inputmode="numeric" aria-label="${cardio ? "Minutos" : "Repetições"}, série ${i + 1}" placeholder="${a.r || (cardio ? "min" : "reps")}" data-ex="${k}" data-i="${i}" data-c="r" value="${esc(s.r)}">${btn("serie", "✓", "marca", `data-v="${k}|${i}" aria-pressed="${!!s.ok}" aria-label="Série ${i + 1} feita"`)}</div>`; }).join("")}
    <details><summary>Como fazer e o que trocar</summary><p>${dica}</p><p><b>Aparelho ocupado?</b> ${troca}.</p></details></section>`;
  }).join("");
  return o + (reg?.fim ? `<div class="c"><h2>Treino concluído</h2>${btn("reabrir", "Reabrir treino", "vaz")}</div>` : btn("concluir", "Concluir treino", "lim larg")) + `<p class="s" style="margin-top:14px">Pare se sentir dor aguda, tontura ou dor no peito e procure atendimento.</p>`;
}
function tEvo() {
  const feitos = Object.keys(S.treinos).filter(fez).sort(), pts = {};
  for (const d of feitos) for (const [k, ss] of Object.entries(S.treinos[d].series || {})) { const m = Math.max(0, ...ss.filter(s => s.ok).map(s => num(s.kg))); if (m > 0 && k !== "est") (pts[k] ??= []).push([d, m]); }
  const ks = Object.keys(pts); if (!ks.includes(exSel)) exSel = ks[0];
  const nR = Object.values(S.comeu).reduce((t, d) => t + Object.values(d).filter(Boolean).length, 0);
  return `<h1>Evolução</h1><section class="c esc"><div class="lin ent" style="text-align:center">${[[feitos.length, "treinos"], [recorde(), "recorde seguido"], [nR, "refeições"]].map(([n, t]) => `<div class="cresce"><b style="font-size:34px" class="num">${n}</b><p class="s" style="margin:0">${t}</p></div>`).join("")}</div></section>
  <section class="c"><h2>Suas cargas</h2>${ks.length ? `<label for="ex">Exercício</label><select id="ex">${ks.map(k => `<option value="${k}" ${k === exSel ? "selected" : ""}>${X[k][0]}</option>`).join("")}</select>${graf(pts[exSel])}` : `<p>Conclua um treino com as cargas preenchidas e o gráfico aparece aqui.</p>`}</section>
  <section class="c"><h2>Treinos feitos</h2>${feitos.length ? feitos.slice(-12).reverse().map(d => `<div class="it lin ent"><h3>${T[S.treinos[d].tipo][0]}</h3><span class="s">${br(d)}</span></div>`).join("") : `<p>O primeiro é o que mais conta.</p>`}</section>`;
}
const num = v => parseFloat(String(v ?? "").replace(",", ".")) || 0;
function graf(p) {
  p = p.slice(-10); const v = p.map(x => x[1]), a = Math.min(...v), b = Math.max(...v), dif = v.at(-1) - v[0];
  const x = i => p.length < 2 ? 160 : 24 + i * 272 / (p.length - 1), y = n => b === a ? 70 : 112 - (n - a) / (b - a) * 78;
  return `<p style="margin-top:12px"><b class="num">${v.at(-1).toLocaleString("pt-BR")} kg</b> <span class="s">${p.length < 2 ? "Primeiro registro" : dif > 0 ? `+${dif.toLocaleString("pt-BR")} kg desde ${br(p[0][0])}` : `Desde ${br(p[0][0])}`}</span></p><svg class="graf" viewBox="0 0 320 146" role="img" aria-label="Maior carga por treino"><polyline fill="none" stroke="#65a30d" stroke-width="3" points="${p.map((q, i) => x(i) + "," + y(q[1])).join(" ")}"/>${p.map((q, i) => `<circle cx="${x(i)}" cy="${y(q[1])}" r="5" fill="#14532d"/>${i === 0 || i === p.length - 1 || q[1] === b ? `<text x="${x(i)}" y="${y(q[1]) - 11}" font-size="12" font-weight="700" text-anchor="middle" fill="#142018">${q[1].toLocaleString("pt-BR")}</text>` : ""}${i === 0 || i === p.length - 1 ? `<text x="${x(i)}" y="140" font-size="11" text-anchor="middle" fill="#56635a">${br(q[0])}</text>` : ""}`).join("")}</svg>`;
}
function tTeste() {
  const d = S.diario[hoje()] || {}, f = S.final;
  return `<h1>Diário do teste</h1><p>Conta a verdade, mesmo se for ruim. É isso que melhora o app.</p>
  <section class="c"><h2>Hoje</h2><label>Como foi usar?</label><div class="chips">${["Fácil", "Mais ou menos", "Difícil"].map(t => chip("uso", t, t, d.uso === t)).join("")}</div>
  <label for="d-ruim">Onde travou ou confundiu?</label><textarea id="d-ruim" data-dia="ruim">${esc(d.ruim)}</textarea><label for="d-bom">O que gostou ou mudaria?</label><textarea id="d-bom" data-dia="bom">${esc(d.bom)}</textarea></section>
  <section class="c"><h2>No fim da semana</h2><label>Pagaria R$ 20 por mês?</label><div class="chips">${["Sim", "Talvez", "Não"].map(t => chip("paga", t, t, f.paga === t)).join("")}</div>
  <label for="f-pq">Por quê?</label><textarea id="f-pq" data-fim="pq">${esc(f.pq)}</textarea></section>
  ${btn("relatorio", "Enviar meu relatório", "larg")}<p class="s" style="margin-top:10px">Você escolhe para quem enviar. O relatório não inclui CEP, idade nem saúde.</p>
  <section class="c"><h3>Seus dados</h3><p class="s">Ficam só neste celular. Se limpar os dados do navegador, eles somem.</p><div class="lin wrap">${btn("backup", "Baixar cópia", "vaz pq")}${btn("apagar", "Apagar tudo", "vaz pq per")}</div></section>`;
}
function relatorio() {
  const f = Object.keys(S.treinos).filter(fez), ds = Object.entries(S.diario).sort(), pr = Object.entries(S.precos);
  let t = `Teste do Zé Proteína: ${S.perfil.nome}\nDesde ${br(S.perfil.inicio)}\nTreinos concluídos: ${f.length}\nRefeições marcadas: ${Object.values(S.comeu).reduce((a, d) => a + Object.values(d).filter(Boolean).length, 0)}\n`;
  if (S.plano && !bloqueado()) t += `Compra calculada: ${real(caixa(lista(S.plano.dias)))} (limite ${real(S.perfil.orcamento)})\n`;
  if (pr.length) t += `\nPreços corrigidos:\n` + pr.map(([k, p]) => `- ${A[k][0]} (${tam(k)}): ${p.antes ? `app ${real(p.antes)}, ` : ""}mercado ${real(p.p)}${p.loja ? " no " + p.loja : ""}`).join("\n") + "\n";
  if (ds.length) t += `\nDiário:\n` + ds.map(([d, x]) => `${br(d)}: ${[x.uso, x.ruim && "travou: " + x.ruim, x.bom && "opinião: " + x.bom].filter(Boolean).join("; ")}`).join("\n") + "\n";
  if (S.final.paga || S.final.pq) t += `\nPagaria R$ 20: ${S.final.paga || "não respondeu"}. ${S.final.pq || ""}`;
  return t.trim();
}
async function enviar(texto) {
  if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(texto); avisar("Copiado. Agora é só colar na conversa."); }
  catch { abrir(`<h2>Copie o texto</h2><textarea style="min-height:240px" readonly>${esc(texto)}</textarea><br><br>${btn("fecha", "Fechar", "larg")}`); }
}

/* ---------- janelas ---------- */
let volta; function abrir(h, c = "folha") { volta = document.activeElement; const m = $("#modal"); m.innerHTML = `<div class="${c}" role="dialog" aria-modal="true" tabindex="-1">${h}</div>`; m.hidden = false; m.firstChild.focus(); }
function fechar() { $("#modal").hidden = true; $("#modal").innerHTML = ""; volta?.isConnected && volta.focus(); }
function verReceita(v) {
  const [i, s] = v.split("|"), r = receita(doDia(+i)[s]), n = nutri(r);
  abrir(`<p class="rot">${SLOT[s]}</p><h2>${r.nome}</h2><p class="s num">Cerca de ${Math.round(n.prot)} g de proteína, ${Math.round(n.kcal / 10) * 10} kcal e ${custoTxt(r)}</p><h3>Para 1 pessoa, alimento cru</h3><ul>${ingr(r).map(([k, q]) => `<li>${A[k][0]}: ${qtd(k, q)}</li>`).join("")}</ul><p>${r.modo}</p>
  <h3>Trocar por</h3>${opcoes(s).filter(x => x.id !== r.id).map(x => [x, nutri(x)]).sort((a, b) => a[1].custo - b[1].custo).map(([x, k]) => `<div class="it lin"><div class="cresce"><b>${x.nome}</b><p class="s num" style="margin:0">${Math.round(k.prot)} g de proteína, ${custoTxt(x)}</p></div>${btn("trocar", "Trocar", "vaz pq", `data-v="${v}|${x.id}"`)}</div>`).join("")}<br>${btn("fecha", "Fechar", "larg")}`);
}
function verPreco(k) {
  const p = info(k).fonte === "meu" ? S.precos[k] : null;
  abrir(`<h2>${A[k][0]} (${tam(k)})</h2><label for="p-v">Preço no seu mercado</label><input id="p-v" inputmode="decimal" placeholder="${preco(k) ? preco(k).toFixed(2).replace(".", ",") : "0,00"}" value="${p ? p.p.toFixed(2).replace(".", ",") : ""}"><p class="s">Para o mesmo tamanho: ${tam(k)}.</p><label for="p-l">Qual mercado?</label><input id="p-l" maxlength="40" value="${esc(p?.loja || "")}">
  <div class="chips" style="margin:14px 0">${chip("casa", k, "Já tenho em casa", S.casa.includes(k))}</div><div class="lin">${btn("fecha", "Cancelar", "vaz")}${btn("salvapreco", "Salvar", "cresce", `data-v="${k}"`)}</div>`);
}
let museOk = [];
function verMuse() {
  abrir(`<h2>Pesquisar perto de mim</h2><p><b>1.</b> Toque em abrir e escolha a conversa do seu Muse. O pedido já vai escrito, com seu CEP. É só enviar.</p>${btn("abremuse", "Abrir WhatsApp", "larg")}<p style="margin-top:14px"><b>2.</b> Copie a resposta inteira, volte aqui e cole.</p><textarea id="m-t" aria-label="Resposta do Muse" placeholder="Cole a resposta aqui" style="min-height:130px"></textarea><p class="s">O Muse pode errar ou inventar preço. Confira os links antes de confiar.</p><div class="lin">${btn("fecha", "Fechar", "vaz")}${btn("lemuse", "Ler preços", "cresce")}</div>`);
}
function festa() {
  const n = sequencia();
  abrir(`<div class="luta"><img src="img/ze-forte.webp" alt=""><img src="img/bro-forte.webp" alt=""></div><h1>${n >= 30 ? "LENDA!" : n >= 14 ? "Imparável!" : n >= 7 ? "PÁ! TUM! 7 ou mais!" : n >= 3 ? "Tá pegando fogo!" : "BORA! Treino feito!"}</h1><p>${n === 1 ? "Sua sequência começou." : `São ${n} treinos seguidos.`}</p>${btn("fecha", "Continuar", "lim larg")}`, "folha festa");
  const f = $(".festa"); for (let i = 0; i < 34; i++) { const c = document.createElement("i"); c.className = "conf"; c.style.cssText = `left:${Math.random() * 100}%;background:${["#a3d635", "#f97316", "#ef4444", "#facc15", "#14532d"][i % 5]};animation-delay:${Math.random() * .9}s`; f.append(c); }
  navigator.vibrate?.([80, 60, 160]);
}
let som; function bip() { try { const o = som.createOscillator(), g = som.createGain(); o.connect(g).connect(som.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); o.stop(som.currentTime + .35); } catch { } navigator.vibrate?.([200, 100, 200]); }
function descanso(seg) {
  if (!seg) return; try { som ??= new AudioContext(); som.resume(); } catch { }
  fimTimer = Date.now() + seg * 1000; clearInterval(relogio); $("#timer")?.remove();
  const e = document.createElement("div"); e.id = "timer"; e.innerHTML = `<span class="num"></span>${btn("pula", "Pular", "lim pq")}`; document.body.append(e);
  const tic = () => { const r = Math.ceil((fimTimer - Date.now()) / 1000); if (r <= 0) { pararTimer(); bip(); avisar("Descanso acabou. Próxima série!"); } else $("span", e).textContent = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
  relogio = setInterval(tic, 250); tic();
}
function pararTimer() { clearInterval(relogio); $("#timer")?.remove(); }
const tog = (a, v) => a.includes(v) ? a.filter(x => x !== v) : [...a, v];
const regHoje = () => S.treinos[hoje()] ??= { tipo: treinoHoje(), series: {}, fim: false };
function serieDe(k, i) { const g = regHoje().series; g[k] ??= []; while (g[k].length <= i) g[k].push({}); return g[k][i]; }
async function cidade(cep) {
  try { const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(6000) }), j = await r.json(); if (j.localidade && S.perfil) { S.perfil.cidade = `${j.localidade}/${j.uf}`; salvar(); render(); } } catch { }
}

/* ---------- ações ---------- */
const AC = {
  aba(v) { aba = v; diaSel = null; render(true); },
  masc(v) { lerForm(); P.mascote = v; render(); }, saude(v) { lerForm(); P.saude = tog(P.saude, v); render(); }, cuidado() { lerForm(); P.cuidado = !P.cuidado; render(); },
  porcao(v) { lerForm(); P.porcao = +v; render(); }, lanche() { lerForm(); P.lanche = !P.lanche; render(); }, evita(v) { lerForm(); P.evita = tog(P.evita, v); render(); },
  dtreino(v) { lerForm(); P.dias = tog(P.dias, +v); render(); },
  volta() { lerForm(); if (passo) passo--; else P = null; render(true); },
  segue() {
    lerForm();
    if (passo === 0 && (!P.nome || !P.idade || P.idade < 10 || P.idade > 110)) return avisar("Preencha seu nome e sua idade.");
    if (passo === 1 && P.cep.replace(/\D/g, "").length !== 8) return avisar("O CEP precisa ter 8 números.");
    if (passo === 1 && P.orcamento < 30) return avisar("Coloque um valor de pelo menos R$ 30.");
    if (passo === 2 && !P.dias.length) return avisar("Escolha pelo menos um dia de treino.");
    if (passo < 2) { passo++; return render(true); }
    const ant = S.perfil, novo = !ant; S.perfil = P; P = null; passo = 0;
    if (S.perfil.cep !== ant?.cep) { S.perfil.cidade = ""; S.precos = {}; S.loja = null; S.mus = {}; memoCh = ""; cidade(S.perfil.cep.replace(/\D/g, "")); }
    if (S.perfil.dias.join() !== ant?.dias.join() && ant) for (const d in S.treinos) if (!S.treinos[d].fim && !Object.keys(S.treinos[d].series).length) delete S.treinos[d];
    const mudou = ant && ["evita", "naoGosto", "lanche", "porcao", "orcamento", "cep"].some(k => String(ant[k]) !== String(S.perfil[k]));
    if (bloqueado()) S.plano = null; else if (novo || mudou || !S.plano) { S.plano = null; gerar(); }
    salvar(); aba = "hoje"; render(true); navigator.storage?.persist?.();
    if (mudou && S.plano) avisar("Montei uma semana nova com seus dados.");
  },
  editar() { P = structuredClone(S.perfil); passo = 0; render(true); },
  gerar() { if (gerar()) { aba = "comida"; render(true); } },
  refazer() { abrir(`<h2>Montar outra semana?</h2><p>A semana atual e os itens marcados na lista serão trocados. Seus preços ficam salvos.</p><div class="lin">${btn("fecha", "Cancelar", "vaz")}${btn("refazerja", "Montar outra", "cresce")}</div>`); },
  refazerja() { fechar(); AC.gerar(); },
  dia(v) { diaSel = +v; render(); },
  comi(v, b) { const d = b.dataset.d || hoje(), c = S.comeu[d] ??= {}; c[v] = !c[v]; salvar(); render(); },
  ver: verReceita, preco: verPreco, fecha: fechar,
  trocar(v) { const [i, s, id] = v.split("|"); S.plano.dias[+i][s] = id; salvar(); fechar(); render(); avisar("Trocado. A lista já foi atualizada."); },
  comprei(v) { S.comprou[v] = !S.comprou[v]; salvar(); render(); },
  casa(v, b) { S.casa = tog(S.casa, v); b.setAttribute("aria-pressed", S.casa.includes(v)); salvar(); render(); },
  salvapreco(k) { const t = $("#p-v").value.trim(); if (t) { const p = num(t); if (p <= 0 || p > 999) return avisar("Confira o preço digitado."); S.precos[k] = { p, t: info(k).t, id: S.loja, loja: $("#p-l").value.trim() || lojaNome(), data: hoje(), antes: info(k).fonte === "meu" ? S.precos[k].antes : info(k).p }; } else delete S.precos[k]; salvar(); fechar(); render(); },
  achar() { const v = num($("#tenho").value); if (v < 30) return avisar("Coloque um valor de pelo menos R$ 30."); S.perfil.orcamento = v; if (gerar()) { render(true); avisar(regiao() ? "Achei. Veja onde comprar." : "Cardápio pronto. Faltam os preços."); } },
  loja(v) { S.loja = v; salvar(); render(); },
  muse: verMuse,
  abremuse() { window.open("https://wa.me/?text=" + encodeURIComponent(pedidoMuse()), "_blank", "noopener"); },
  lemuse() {
    const ok = lerMuse($("#m-t").value); if (!ok.length) return avisar("Não achei preços nesse texto. Copie a resposta inteira do Muse.");
    museOk = ok; const dif = x => { const p = info(x.k); if (!p.p) return false; const v = x.p / x.t / (p.p / p.t); return v > 2 || v < .5; };
    fechar(); abrir(`<h2>Achei ${ok.length} ${ok.length === 1 ? "preço" : "preços"}</h2>${ok.map(x => `<div class="it"><h3>${A[x.k][0]}: ${real(x.p)}</h3><p class="s" style="margin:0">${qtd(x.k, x.t)}, ${esc(x.loja)}${x.visto ? ", " + esc(x.visto) : ""}</p>${dif(x) ? `<p style="color:#b45309;margin:0"><b>Muito diferente dos outros mercados. Confira.</b></p>` : ""}</div>`).join("")}<div class="lin">${btn("fecha", "Cancelar", "vaz")}${btn("salvamuse", "Usar estes preços", "cresce")}</div>`);
  },
  salvamuse() {
    for (const x of museOk) { const k = x.k; const n = x.loja || "Mercado"; S.mus[n] ??= {}; S.mus[n][k] = [x.p, x.t, `${A[k][0]} ${qtd(k, x.t)}`]; }
    museOk = []; memoCh = ""; if (S.plano) S.loja = comparar(lista(S.plano.dias))[0].id; salvar(); fechar(); render(true); avisar("Pronto. Comparei os mercados.");
  },
  mandar() { const m = lista(S.plano.dias); enviar("Lista do mercado\n" + Object.entries(m).filter(([k]) => !S.casa.includes(k)).map(([k, q]) => `- ${A[k][0]}: ${comprar(k, q)}`).join("\n") + `\n${semPreco(m).length ? "Total só dos itens com preço" : "Total"}: ${real(caixa(m))}${lojaNome() ? " em " + lojaNome() : ""}`); },
  tipo(v) { const g = S.treinos[hoje()]; if (g?.fim) return avisar("O treino de hoje já foi concluído."); if (g) g.tipo = v; else S.treinos[hoje()] = { tipo: v, series: {}, fim: false }; salvar(); render(); },
  serie(v) { const [k, i] = v.split("|"), s = serieDe(k, +i), a = ultima(k, hoje())?.[+i]; s.ok = !s.ok; if (s.ok) { s.kg ||= a?.kg || ""; s.r ||= a?.r || ""; descanso(X[k][4]); } salvar(); render(); },
  pula: pararTimer,
  concluir() { const g = regHoje(); if (!T[g.tipo][1].some(k => g.series[k]?.some(s => s.ok))) return avisar("Marque pelo menos uma série feita."); g.fim = true; pararTimer(); salvar(); render(true); festa(); },
  reabrir() { S.treinos[hoje()].fim = false; salvar(); render(); },
  uso(v) { (S.diario[hoje()] ??= {}).uso = v; salvar(); render(); }, paga(v) { S.final.paga = v; salvar(); render(); },
  relatorio() { enviar(relatorio()); },
  backup() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })); a.download = `ze-proteina-${hoje()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  apagar() { abrir(`<h2>Apagar tudo?</h2><p>Treinos, comida e diário somem deste celular. Não dá para desfazer.</p><div class="lin">${btn("fecha", "Cancelar", "vaz")}${btn("apagarja", "Apagar", "cresce per vaz")}</div>`); },
  apagarja() { S = structuredClone(VAZIO); localStorage.removeItem(CHAVE); P = null; passo = 0; fechar(); render(true); },
};
document.addEventListener("click", e => { if (e.target.id === "modal") return fechar(); const b = e.target.closest("[data-a]"); if (b && !b.disabled) AC[b.dataset.a](b.dataset.v, b); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) fechar(); });
document.addEventListener("input", e => {
  const d = e.target.dataset;
  if (d.ex) { serieDe(d.ex, +d.i)[d.c] = e.target.value; salvar(); }
  if (d.dia) { (S.diario[hoje()] ??= {})[d.dia] = e.target.value; salvar(); }
  if (d.fim) { S.final[d.fim] = e.target.value; salvar(); }
});
document.addEventListener("change", e => { if (e.target.id === "ex") { exSel = e.target.value; render(); } });
let ultimoDia = hoje(); document.addEventListener("visibilitychange", () => { if (!document.hidden && hoje() !== ultimoDia) { ultimoDia = hoje(); diaSel = null; if (!P) render(true); } });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => { });
render(true);
