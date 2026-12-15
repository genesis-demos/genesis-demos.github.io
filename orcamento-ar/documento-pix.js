// CPF/CNPJ e Pix copia e cola. Funções puras, sem tela: o navegador usa window.DocPix e o teste usa require().
// Fontes das regras: Manual de Padrões para Iniciação do Pix (BR Code, Banco Central) e cálculo de dígito
// verificador da Receita Federal, incluindo o CNPJ com letras que vale desde julho de 2026.
(function (raiz, criar) {
  if (typeof module === 'object' && module.exports) module.exports = criar();
  else raiz.DocPix = criar();
})(this, function () {
  const limpar = t => String(t ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const tipoDoc = t => { const d = limpar(t); return /^\d{0,11}$/.test(d) ? 'CPF' : 'CNPJ'; };

  // Soma ponderada módulo 11. Pesos crescem da direita para a esquerda, de 2 até o teto, e recomeçam.
  function digito(corpo, teto) {
    let soma = 0, peso = 2;
    for (let i = corpo.length - 1; i >= 0; i--) {
      soma += (corpo.charCodeAt(i) - 48) * peso;
      peso = peso === teto ? 2 : peso + 1;
    }
    const resto = soma % 11;
    return String(resto < 2 ? 0 : 11 - resto);
  }
  function docValido(t) {
    const d = limpar(t), cpf = /^\d{11}$/.test(d), cnpj = /^[0-9A-Z]{12}\d{2}$/.test(d);
    if ((!cpf && !cnpj) || /^(.)\1*$/.test(d)) return false;
    const base = d.slice(0, -2), teto = cpf ? 11 : 9;
    const d1 = digito(base, teto);
    return d.slice(-2) === d1 + digito(base + d1, teto);
  }
  function mascaraDoc(t) {
    const d = limpar(t).slice(0, 14);
    const [cortes, seps] = tipoDoc(d) === 'CPF' ? [[3, 6, 9], ['.', '.', '-']] : [[2, 5, 8, 12], ['.', '.', '/', '-']];
    return [...d].map((c, i) => { const k = cortes.indexOf(i); return (k >= 0 ? seps[k] : '') + c; }).join('');
  }
  /** Aviso para a tela: vazio quando está certo ou em branco. */
  function avisoDoc(t) {
    const d = limpar(t);
    if (!d || docValido(d)) return '';
    if (d.length < 11) return 'Documento incompleto.';
    if (d.length > 11 && d.length < 14) return 'CNPJ incompleto.';
    return `${tipoDoc(d)} não confere. Olha os números de novo.`;
  }

  const TIPOS_CHAVE = { doc: 'CPF ou CNPJ', fone: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória' };
  /** Deixa a chave no formato que o Banco Central exige. Lança Error com texto para a tela se não servir. */
  function chavePix(tipo, valor) {
    const v = String(valor ?? '').trim();
    if (!v) throw new Error('Falta a chave Pix em Ajustes.');
    if (tipo === 'doc') {
      if (!docValido(v)) throw new Error('A chave Pix não é um CPF ou CNPJ válido.');
      return limpar(v);
    }
    if (tipo === 'fone') {
      let n = v.replace(/\D/g, '');
      if (n.length > 11 && n.startsWith('55')) n = n.slice(2);
      if (!/^[1-9]\d9\d{8}$/.test(n)) throw new Error('A chave Pix de celular precisa do DDD e 9 dígitos.');
      return '+55' + n;
    }
    if (tipo === 'email') {
      const e = v.toLowerCase();
      if (e.length > 77 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('A chave Pix não é um e-mail válido.');
      return e;
    }
    const a = v.toLowerCase();
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(a)) throw new Error('A chave aleatória do Pix está incompleta.');
    return a;
  }

  /** CRC-16/CCITT-FALSE: polinômio 0x1021, início 0xFFFF. */
  function crc16(texto) {
    let crc = 0xFFFF;
    for (const c of texto) {
      crc ^= c.charCodeAt(0) << 8;
      for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const simples = (t, max) => String(t ?? '').normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

  /** Código Pix copia e cola com valor fixo. */
  function pixCopiaECola({ tipo, chave, nome, cidade, valor, id }) {
    const centavos = Math.round(Number(valor) * 100);
    if (!(centavos > 0)) throw new Error('O valor do Pix precisa ser maior que zero.');
    const n = simples(nome, 25), c = simples(cidade, 15);
    if (!n) throw new Error('Falta o nome da empresa em Ajustes.');
    if (!c) throw new Error('Falta a cidade em Ajustes.');
    const txid = String(id ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    const corpo = campo('00', '01')
      + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chavePix(tipo, chave)))
      + campo('52', '0000') + campo('53', '986') + campo('54', (centavos / 100).toFixed(2))
      + campo('58', 'BR') + campo('59', n) + campo('60', c) + campo('62', campo('05', txid)) + '6304';
    return corpo + crc16(corpo);
  }
  return { limpar, tipoDoc, docValido, mascaraDoc, avisoDoc, TIPOS_CHAVE, chavePix, crc16, pixCopiaECola };
});
