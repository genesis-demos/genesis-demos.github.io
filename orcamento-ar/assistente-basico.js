// Assistente básico: entende os pedidos comuns do instalador por regras, sem chave, sem internet e sem servidor.
// Recebe e devolve o mesmo formato da IA (dados/esquema.json). O que não reconhece, ele diz que não entendeu e não mexe.
(function (raiz, criar) {
  if (typeof module === 'object' && module.exports) module.exports = criar();
  else raiz.AssistenteBasico = criar();
})(this, function () {
  const TAM = [9000, 12000, 18000, 24000, 30000];
  const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, dezoito: 18, vinte: 20, trinta: 30 };
  const COMODO = '(?:salas?(?: de (?:estar|jantar|tv|reuniao|reunioes|espera))?|quartos?(?! andar)(?: d[eo] (?:casal|hospedes?|visitas?))?|dormitorios?|suites?|cozinhas?|escritorios?|lojas?|consultorios?|recepcao|area gourmet|garagem|academia|salao|closet|lavanderia|varanda|estudio|churrasqueira)';
  const COLETIVO = /escritorio|loja|consultorio|clinica|recepcao|academia|salao|escola|comercio|empresa|restaurante|igreja|hotel/;
  const n = t => Number(String(t).replace(',', '.'));
  // Tira acento sem mudar o tamanho do texto, para cortar o original no mesmo ponto.
  const plano = t => [...t].map(c => c === '²' ? '2' : c === '×' ? 'x' : (c.normalize('NFD')[0] || c)).join('').toLowerCase().replace(/(compr[a-z]+ [^,;.]*n)a loja/g, (m, x) => x + 'a ####');
  const numeros = t => t.replace(/\bvinte e quatro\b/g, '24').replace(/[a-z]+/g, p => Object.hasOwn(NUM, p) ? NUM[p] : p);
  const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
  const NOMES = { suite: 'Suíte', escritorio: 'Escritório', consultorio: 'Consultório', recepcao: 'Recepção', 'area gourmet': 'Área gourmet', salao: 'Salão', estudio: 'Estúdio', dormitorio: 'Dormitório', 'sala de reuniao': 'Sala de reunião', 'sala de reunioes': 'Sala de reuniões', 'quarto de hospedes': 'Quarto de hóspedes', 'sala de tv': 'Sala de TV' };
  const singular = c => c.replace(/^(sala|quarto|dormitorio|suite|cozinha|escritorio|loja|consultorio)s/, '$1');
  const nomeComodo = c => NOMES[c] || maiuscula(c);

  function frases(original) {
    const p = plano(original).replace(/quente e frio/g, 'quente & frio').replace(/vinte e quatro/g, 'vinte & quatro');
    const saida = []; let ini = 0;
    for (const m of p.matchAll(/;|\n|[.!?](?=\s|$)|,(?!\d)| e (?!meio)/g)) { saida.push([ini, m.index]); ini = m.index + m[0].length; }
    saida.push([ini, p.length]);
    return saida.map(([a, b]) => ({ o: original.slice(a, b).trim(), t: numeros(p.slice(a, b).replace('vinte & quatro', '24').trim()) })).filter(f => f.t);
  }
  function lerBtu(t) {
    const m = t.match(/\b(\d{1,2})(?:\s*mil\b|[.]?000\b|\s*k\b)/);
    const curto = !m && t.match(/\b1 (?:ar )?(?:de )?(9|12|18|24|30) n[oa]\b/); // "um de 18 na sala"
    return m ? +m[1] * 1000 : curto ? +curto[1] * 1000 : 0;
  }
  function lerArea(t, temComodo) {
    let m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:m|metros?)?\s*(?:x|por)\s*(\d+(?:[.,]\d+)?)/);
    if (m) return Math.round(n(m[1]) * n(m[2]) * 10) / 10;
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:m2\b|mts?2\b|metros? quadrados?)/);
    if (m) return n(m[1]);
    if (!temComodo || /cano|tubo|tubula|distancia/.test(t)) return 0;
    m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:m|mts|metros?)\b/) || t.match(new RegExp(COMODO + '\\s*(?:de|com|tem)?\\s*(\\d+(?:[.,]\\d+)?)(?![\\d.,]|\\s*(?:mil|k\\b|btu|%|pessoa|aparelho|reais|por))'));
    return m && n(m[1]) >= 4 ? n(m[1]) : 0;
  }
  function lerCano(t) {
    if (!/cano|tubo|tubula|distancia/.test(t)) return null;
    const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:m|mts|metros?)\b(?!2)/);
    return m ? Math.min(60, n(m[1])) : null;
  }
  function servico(t, btu) {
    if (/desinstal/.test(t)) return 'desinstalacao';
    if (/remanej|(?:troca|muda)r? (?:\w+ ){0,3}de lugar/.test(t)) return 'remanejamento';
    if (/(?:re)?carga de gas|completar? (?:o )?gas|recarreg/.test(t)) return /\br-?32\b/.test(t) ? 'gas_r32' : 'gas_r410a';
    if (/preventiva/.test(t)) return 'preventiva';
    if (/limpeza simples|limpar? (?:so )?(?:o )?filtro/.test(t)) return 'limpeza_simples';
    if (/higieni|limpeza|\blimpar?\b/.test(t)) return /cassete|piso.?teto/.test(t) ? 'higienizacao_cassete' : btu >= 18000 ? 'higienizacao_18a30' : 'higienizacao_ate12';
    return null;
  }
  function quantos(t) {
    const m = t.match(/(\d+)\s*(?:aparelhos?|splits?|ar(?:es|s)?\b|maquinas?|unidades?|equipamentos?)/) || t.match(/^(?:\w+ )?(\d+) de \d+ ?mil/)
      || t.match(/(?:higieni\w+|limpeza|limpar|preventiva|desinstal\w+)(?: completa| simples)?(?: de| em| n[oa]s| d[oa]s)? (\d+)\b(?!\s*(?:mil|[.]?000|btu|k\b))/);
    return m ? Math.max(1, Math.min(99, +m[1])) : 1;
  }
  function carga(a) { return a.area ? (a.area * 600 + Math.max(0, a.pessoas - 1) * 600 + a.eletronicos * 600) * (a.sol ? 1.1 : 1) : 0; }

  const DUVIDAS = [
    [/cano|tubo|tubula|distancia/, 'Depende do modelo. De 9 e 12 mil, o máximo costuma ficar entre 10 e 20 m; 18 mil, entre 20 e 25 m. Passou de 3 a 5 m, confere no manual se precisa de carga extra de gás.'],
    [/r-?32|r-?410|r-?22/, 'R-32 é o mais novo e eficiente, mas é levemente inflamável e pede ferramenta compatível. R-410A é comum nos aparelhos de alguns anos atrás. R-22 é de aparelho antigo. Um não substitui o outro.'],
    [/disjuntor|amper|cabo|fio|fiacao|bitola eletrica/, 'Circuito exclusivo. De referência: 9 e 12 mil, 10 a 16 A; 18 mil, 15 a 20 A; 24 mil, 16 a 20 A; 30 mil, 20 a 25 A. Cabo de 2,5 mm² até uns 20 A. Vale o manual e a NBR 5410.'],
    [/bitola|polegada/, '9 e 12 mil usam 1/4" com 3/8". De 18 mil pra cima, normalmente 1/4" com 1/2"; 24 e 30 mil podem pedir 5/8". Confere no manual.'],
    [/pmoc/, 'O PMOC é obrigatório em ambiente climatizado de uso público e coletivo, como comércio, escritório, clínica e escola (Lei 13.589/2018). É um bom gancho pra contrato mensal.'],
    [/higieni|limpeza|limpar|manutencao/, 'Filtro a cada 15 a 30 dias, pelo cliente. Higienização completa uma vez por ano em casa e a cada 6 meses em comércio ou uso pesado.'],
    [/gas/, 'A carga de fábrica costuma valer pra 3 a 5 m de tubo. Depois disso, em geral 15 a 20 g por metro em 9 e 12 mil e 30 g por metro de 18 mil pra cima. Confere no manual.'],
    [/consumo|gasta|luz|energia|inverter/, 'Inverter economiza uns 35% a 40% contra o convencional. A conta de luz estimada aparece no orçamento quando tem aparelho.'],
    [/btu|potencia|tamanho|qual ar/, 'Conta prática: 600 BTU por m², mais 600 por pessoa além da primeira e por eletrônico, e 10% a mais com sol da tarde. Me diz o cômodo e o tamanho que eu monto.']
  ];
  const AJUDA = 'Não entendi esse pedido, então não mexi em nada. Tenta assim: “sala de 25 m² e quarto de 12, modelo médio, 6 metros de cano na sala”.';

  function responder(texto, atual) {
    const e = JSON.parse(JSON.stringify(atual));
    for (const k of ['ars', 'serv', 'itens']) e[k] = e[k] || [];
    const antes = JSON.stringify(e), todo = numeros(plano(texto)), alertas = [], avisar = a => { if (!alertas.includes(a)) alertas.push(a); };
    const fim = (modo, resposta) => ({ ...(modo === 'pergunta' ? atual : e), modo, resposta, alertas: modo === 'pergunta' ? [] : alertas.slice(0, 3) });
    const dinheiro = /r\$\s*\d|\d\s*(?:reais|pila|conto)/.test(todo);

    const duvida = /\?|^(?:qual|quais|quant[oa]s?|como|por ?que|o que|quando|da pra|posso|pode|precisa)\b/.test(todo.trim());
    if (duvida && !new RegExp(COMODO).test(todo) && !dinheiro) {
      const d = DUVIDAS.find(([r]) => r.test(todo));
      return fim('pergunta', d ? d[1] : 'Essa eu não sei responder no modo básico. Com a chave grátis do Gemini em Ajustes, o assistente completo responde.');
    }

    if (/(?:outro|novo) (?:orcamento|cliente)|comeca(?:r)? do zero/.test(todo)) Object.assign(e, { ars: [], serv: [], itens: [], cliNome: '', desconto: 0, nivel: 'tipico' });
    const nome = texto.match(/(?:[Cc]liente(?: é| se chama| chama)?|[Nn]ome(?: dele| dela| do cliente| é)?|[Pp]r[ao]|[Pp]ara)(?: [oa])?(?: (?:[Dd]ona|[Ss]eu|[Ss]ra?\.?))?:? ((?:[A-ZÀ-Ú][a-zà-ú]+)(?: (?:d[aeo]s? )?[A-ZÀ-Ú][a-zà-ú]+)*)/);
    if (nome && !new RegExp('^' + COMODO).test(plano(nome[1]))) e.cliNome = nome[1];

    const branco = a => !a.area && !a.btu && /^(?:ar \d+)?$/i.test(a.nome || '');
    const tirarBrancos = () => { e.ars = e.ars.filter(a => !branco(a)); };
    const novoAr = nm => { const a = { nome: nm, area: null, btu: 0, tipo: 'inverter_quente_frio', faixa: 'mediana', metros: 3, suporte: true, eletrica: false, sol: false, pessoas: 2, eletronicos: 1 }; e.ars.push(a); return a; };
    const achar = c => e.ars.filter(a => plano(a.nome).startsWith(c.split(' ')[0]) && (c.indexOf(' ') < 0 || plano(a.nome).startsWith(c)));
    const deTodos = {}, soltos = {}, criados = new Set(), comArea = new Set(), forca = new Set(), tocados = new Set(), somados = new Set();
    let alvo = null, servAtivo = null, aparelhosSoltos = 0;
    const somar = (id, q, mais) => {
      const s = e.serv.find(x => x.id === id);
      if (!s) e.serv.push({ id, qtd: q }); else s.qtd = mais || somados.has(id) ? s.qtd + q : q;
      somados.add(id); tirarBrancos();
    };

    for (const { o, t } of frases(texto)) {
      // valor em dinheiro vira item avulso
      const grana = o.match(/R\$\s*(\d[\d.]*(?:,\d+)?)|(\d[\d.]*(?:,\d+)?)\s*(?:reais|pilas?|contos?)/i);
      if (grana) {
        const nm = o.slice(0, grana.index).replace(/^\s*(?:(?:e|mais|adiciona|adicionar|coloca|colocar|põe|poe|bota|inclui|incluir|cobra|cobrar|soma|um|uma|o|a|item)\s+)+/i, '').replace(/\s*(?:de|por|a|no valor de|:|-)\s*$/i, '').trim();
        const v = Number((grana[1] || grana[2]).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
        if (nm && v > 0) { const ja = e.itens.find(i => plano(i.nome) === plano(nm)); if (ja) ja.valor = v; else e.itens.push({ nome: maiuscula(nm), valor: v }); tirarBrancos(); }
        else avisar('Não peguei o nome desse item. Escreve assim: “furo em concreto de 150 reais”.');
        continue;
      }
      // condições gerais
      const perc = t.match(/(\d+(?:[.,]\d+)?)\s*(?:%|por cento)/);
      if (/(?:tira|sem|remove|zera)r? (?:o )?desconto/.test(t)) { e.desconto = 0; continue; }
      if (perc) {
        const v = Math.min(100, n(perc[1]));
        if (/lucro|margem/.test(t)) e.margemAp = v;
        else if (/desc|abat/.test(t)) e.desconto = v;
        else avisar(`Esses ${v}% são de desconto ou de lucro no aparelho? Não mexi.`);
      }
      if (/cobra(?:r)? (?:mais |bem )?caro|servico dificil|preco (?:alto|dificil)/.test(t)) e.nivel = 'max';
      else if (/(?:preco|valor) de amigo|cobra(?:r)? (?:mais |bem )?barato|camarada/.test(t)) e.nivel = 'min';
      else if (/preco normal/.test(t)) e.nivel = 'tipico';
      if (/concreto|andaime|rapel|\d o andar|(?:segundo|terceiro|quarto|quinto|sexto) andar|sem sacada/.test(t)) avisar('Acesso difícil ou furo em concreto: é bom cobrar à parte. Me diz o valor que eu ponho como item.');

      const comodos = [...t.matchAll(new RegExp('(?:(\\d+)\\s+)?(?<![a-z])(' + COMODO + ')(?![a-z])', 'g'))].map(m => ({ q: m[1] ? +m[1] : 1, c: singular(m[2]) }));
      const btu = lerBtu(t);
      if (btu && !TAM.includes(btu)) avisar(`Não tenho preço de ${btu / 1000} mil BTU. Uso 9, 12, 18, 24 ou 30 mil.`);

      // serviços sem instalação
      const sv = servico(t, btu);
      if (sv) {
        const q = quantos(t); servAtivo = sv; somar(sv, q, /\bmais\b/.test(t));
        if (sv === 'gas_r410a' && !/410/.test(t)) avisar('Pus gás R-410A. Se o aparelho for R-32, me avisa.');
        if (sv === 'higienizacao_ate12' && !btu) avisar('Considerei aparelho de até 12 mil. Se for maior, me diz a potência.');
        continue;
      }
      if (servAtivo && !/instal|cano|m2/.test(t) && (btu || comodos.length) && !lerArea(t, comodos.length)) {
        const id = servAtivo.startsWith('higienizacao') && btu ? (btu >= 18000 ? 'higienizacao_18a30' : 'higienizacao_ate12') : servAtivo;
        somar(id, btu ? quantos(t) : comodos.reduce((s, c) => s + c.q, 0)); continue;
      }

      // remover cômodo
      if (comodos.length && /\b(?:tira|tirar|remove|remover|retira|exclui|apaga)\b/.test(t)) {
        for (const { c } of comodos) { const l = achar(c); if (l.length) e.ars = e.ars.filter(a => !l.includes(a)); else avisar(`Não achei ${nomeComodo(c)} nesse orçamento.`); }
        if (!e.ars.length) alvo = null;
        continue;
      }

      // o que essa frase diz do aparelho
      const p = {}, area = lerArea(t, comodos.length > 0), cano = lerCano(t);
      if (area) p.area = area;
      if (TAM.includes(btu)) p.btu = btu;
      if (cano !== null) p.metros = cano;
      if (/(?:sem|nao (?:pega|bate|tem)) sol/.test(t)) p.sol = false; else if (/\bsol\b|telhado|muito quente/.test(t)) p.sol = true;
      if (/(?:ja tem|com) (?:a |o )?(?:tomada|ponto|disjuntor)/.test(t) && !/nov[oa]/.test(t)) p.eletrica = false; else if (/tomada|disjuntor|fiacao|circuito|ponto eletrico|nao tem ponto|sem ponto/.test(t)) p.eletrica = true;
      if (/sem suporte|no chao|na laje|na sacada/.test(t)) p.suporte = false; else if (/com suporte/.test(t)) p.suporte = true;
      const gente = t.match(/(\d+) pessoas?/); if (gente) p.pessoas = Math.max(1, +gente[1]);
      const g = {};
      if (/ja (?:tem|comprou|possui) (?:o (?:ar|aparelho)|\d|ar\b|aparelho)|cliente (?:ja )?(?:tem|comprou) (?:o |\d)|ja comprou|cliente ja tem(?! (?:a |o )?(?:tomada|ponto|disjuntor|suporte))|(?:so|somente|apenas) (?:a )?instala/.test(t) && !/tem \d+ ?(?:m|pessoa|comodo)/.test(t)) g.faixa = 'cliente';
      else if (/\btop\b|melhor|premium/.test(t)) g.faixa = 'p75';
      else if (/\bmedi[oa]\b|intermediari/.test(t)) g.faixa = 'mediana';
      else if (/economic|basic[oa]|em conta|mais barat/.test(t) && !/cobra/.test(t)) g.faixa = 'p25';
      if (/so frio/.test(t)) g.tipo = 'inverter_frio';
      else if (/convencional|on.?off|barat\w+ possivel/.test(t)) g.tipo = 'on_off';
      else if (/quente & frio|inverter/.test(t)) g.tipo = 'inverter_quente_frio';
      const quente = /fogao|forno|cozinha|academia|churrasqueira/.test(t);

      if (comodos.length) {
        servAtivo = null;
        const mais = /\b(?:mais|outr[oa]|adiciona|acrescenta|inclui)\b/.test(t) && !/mais (?:barat|em conta)/.test(t);
        alvo = [];
        for (const { q, c } of comodos) {
          let l = achar(c);
          if (!l.length || mais || (p.area && l.every(a => comArea.has(a))) || q > l.length) {
            tirarBrancos(); const ja = achar(c).length, total = ja + (mais || !l.length || (p.area && comArea.size) ? q : q - ja);
            l = []; for (let i = ja; i < total; i++) { const a = novoAr(nomeComodo(c) + (total > 1 ? ' ' + (i + 1) : '')); criados.add(a); l.push(a); }
            if (ja === 1 && total > 1) { const a = achar(c)[0]; if (plano(a.nome) === c) a.nome += ' 1'; }
          }
          alvo.push(...l);
        }
        for (const a of alvo) { Object.assign(a, p, g); tocados.add(a); if (p.area) comArea.add(a); if (quente) forca.add(a); if (p.btu) a.fixo = true; }
      } else {
        if (alvo && alvo.length) { for (const a of alvo) { Object.assign(a, p); if (p.area) comArea.add(a); if (p.btu) a.fixo = true; if (quente) forca.add(a); } } else Object.assign(soltos, p);
        Object.assign(deTodos, g);
        if (p.btu && !alvo) aparelhosSoltos += quantos(t);
      }
    }

    // potência ou medida sem cômodo: usa os aparelhos que já existem ou cria
    const reais = () => e.ars.filter(a => !branco(a));
    if (Object.keys(soltos).length || Object.keys(deTodos).length) {
      if (!reais().length && (soltos.btu || soltos.area)) { tirarBrancos(); for (let i = 0; i < Math.max(1, aparelhosSoltos); i++) criados.add(novoAr('')); }
      const l = criados.size ? [...criados] : e.ars;
      for (const a of l) { Object.assign(a, deTodos); if (!tocados.has(a) || l.length === 1) { Object.assign(a, soltos); if (soltos.btu) a.fixo = true; } }
      if (!criados.size && l.length > 1 && Object.keys(soltos).length) avisar('Apliquei em todos os aparelhos. Se era só num, me diz qual cômodo.');
    }

    for (const a of forca) if (a.area && !a.fixo && e.ars.includes(a)) {
      const i = TAM.findIndex(x => x >= carga(a)); a.btu = TAM[i < 0 ? 4 : Math.min(4, i + 1)];
      avisar(`${a.nome || 'Esse cômodo'} tem fonte de calor (fogão, forno ou muita gente): subi uma potência.`);
    }
    e.ars.forEach(a => { delete a.fixo; });
    const mudou = JSON.stringify(e) !== antes;
    if (!mudou) return alertas.length ? { ...fim('pergunta', alertas[0]) } : fim('pergunta', AJUDA);

    const semArea = e.ars.filter(a => !a.area && !a.btu && a.faixa !== undefined && criados.has(a));
    if (semArea.length) avisar(`Falta o tamanho (m²) ou a potência: ${semArea.map(a => a.nome || 'aparelho').join(', ')}.`);
    if (e.ars.some(a => carga(a) > 30000)) avisar('Passa de 30 mil BTU: divide em dois aparelhos ou usa piso-teto ou cassete.');
    if (e.ars.some(a => a.metros > 10)) avisar('Tubulação longa: confere o máximo no manual e cobra a carga extra de gás.');
    if (COLETIVO.test(todo)) avisar('Ambiente de uso coletivo precisa de PMOC. Dá pra oferecer contrato de manutenção.');

    const fez = [];
    const ars0 = JSON.stringify(atual.ars || []), serv0 = JSON.stringify(atual.serv || []), itens0 = JSON.stringify(atual.itens || []);
    if (JSON.stringify(e.ars) !== ars0) fez.push(e.ars.length ? `${e.ars.length} ${e.ars.length === 1 ? 'aparelho' : 'aparelhos'} (${e.ars.map((a, i) => a.nome || 'Ar ' + (i + 1)).join(', ')})` : 'sem aparelho pra instalar');
    if (JSON.stringify(e.serv) !== serv0) { const q = e.serv.reduce((s, x) => s + x.qtd, 0); fez.push(`serviço em ${q} ${q === 1 ? 'aparelho' : 'aparelhos'}`); }
    if (JSON.stringify(e.itens) !== itens0) fez.push('item avulso');
    if (e.desconto !== atual.desconto) fez.push(e.desconto ? `desconto de ${e.desconto}%` : 'sem desconto');
    if (e.margemAp !== atual.margemAp) fez.push(`lucro de ${e.margemAp}% no aparelho`);
    if (e.nivel !== atual.nivel) fez.push({ min: 'preço de amigo', tipico: 'preço normal', max: 'preço de serviço difícil' }[e.nivel]);
    if (e.cliNome !== atual.cliNome) fez.push(`cliente ${e.cliNome || 'em branco'}`);
    return fim('orcamento', `Feito: ${fez.join('; ')}. Dá uma conferida.`);
  }
  return { responder };
});
