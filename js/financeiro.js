const JuristaFinanceiro = (() => {
  const centavos = valor => Math.round(valor * 100);
  const diaEmMs = 86400000;
  const multa = 0.02;
  const moraMensal = 0.01;

  function dataValida(data) {
    if (typeof data !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(data)) return false;
    const instante = Date.parse(data);
    return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === data;
  }

  function calcularTabela(valor, taxa, quantidade) {
    if (!Number.isSafeInteger(centavos(valor)) || valor <= 0 ||
        !Number.isFinite(taxa) || taxa < 0 || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 120) return null;
    const taxaDecimal = taxa / 100;
    const parcelaExata = taxaDecimal === 0 ? valor / quantidade
      : valor * (taxaDecimal / -Math.expm1(-quantidade * Math.log1p(taxaDecimal)));
    const total = centavos(parcelaExata * quantidade);
    if (!Number.isSafeInteger(total) || total < quantidade) return null;
    const regular = quantidade === 1 ? total
      : Math.min(centavos(parcelaExata), Math.floor((total - 1) / (quantidade - 1)));
    return { regular, total, ultima: total - (quantidade - 1) * regular, juros: total - centavos(valor) };
  }

  function distribuirPrincipal(contrato) {
    let restante = centavos(contrato.valor);
    let capacidade = contrato.parcelas.reduce((total, p) => total + centavos(p.valor), 0);
    for (const p of contrato.parcelas) {
      const valor = centavos(p.valor);
      capacidade -= valor;
      const juros = Math.round(restante * Math.max(0, contrato.taxa) / 100);
      p.principal = Math.max(0, restante - capacidade, Math.min(restante, valor - juros));
      p.principal = Math.min(valor, p.principal);
      restante -= p.principal;
    }
  }

  function repartirValor(valor, principal, juros, encargos) {
    const pagoEncargos = Math.min(valor, encargos);
    const pagoJuros = Math.min(valor - pagoEncargos, juros);
    return { principal: Math.min(principal, valor - pagoEncargos - pagoJuros), juros: pagoJuros, encargos: pagoEncargos };
  }

  function estadoParcela(parcela, data, antesDoPagamento) {
    const pagamentos = parcela.pagamentos ?? [];
    const reagendamentos = parcela.reagendamentos ?? [];
    const ajustes = parcela.ajustes ?? [];
    const valorParcela = centavos(parcela.valor);
    let principal = parcela.principal ?? valorParcela;
    let incorporados = parcela.encargosIncorporados ?? 0;
    let juros = valorParcela - principal - incorporados;
    let saldo = valorParcela, encargos = 0, recebido = 0, baixado = 0;
    let vencimento = reagendamentos[0]?.anterior ?? parcela.venc;
    let ultimaData = vencimento, multaAplicada = false;

    function acumular(ate) {
      const desde = ultimaData > vencimento ? ultimaData : vencimento;
      if (saldo > 0 && ate > desde) {
        if (!multaAplicada) encargos += Math.round(saldo * multa);
        multaAplicada = true;
        encargos += saldo * moraMensal * ((Date.parse(ate) - Date.parse(desde)) / diaEmMs / 30);
      }
      ultimaData = ate;
    }

    const eventos = [
      ...pagamentos.filter(p => !p.estornadoEm || p.estornadoEm > data ||
        (antesDoPagamento && p.estornadoEm === data &&
          (!p.estornadoEmHora || !antesDoPagamento.hora || p.estornadoEmHora >= antesDoPagamento.hora)))
        .map(p => ({ ...p, tipo: 'pagamento' })),
      ...reagendamentos.map(r => ({ ...r, tipo: 'reagendamento' })),
      ...ajustes.map(a => ({ ...a, tipo: 'ajuste' }))
    ].filter(evento => evento.data < data || (evento.data === data && (!antesDoPagamento || evento.id < antesDoPagamento.id)))
      .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);

    for (const evento of eventos) {
      acumular(evento.data);
      if (evento.tipo === 'reagendamento') {
        vencimento = evento.novo;
        continue;
      }
      const valor = centavos(evento.valor);
      const mora = evento.legado ? 0 : Math.round(encargos);
      const rateio = repartirValor(valor, principal, juros, mora + incorporados);
      const emMora = Math.min(mora, rateio.encargos);
      principal -= rateio.principal;
      juros -= rateio.juros;
      incorporados -= rateio.encargos - emMora;
      saldo = principal + juros + incorporados;
      if (!evento.legado) encargos = mora - emMora;
      else if (saldo === 0) encargos = 0;
      if (evento.tipo === 'pagamento') recebido += valor;
      else baixado += rateio.principal + rateio.juros + rateio.encargos - emMora;
    }
    acumular(data);
    encargos = Math.round(encargos);
    return { saldo, encargos, total: saldo + encargos, recebido, principal, juros, incorporados, vencimento, baixado };
  }

  function distribuicaoPagamento(parcela, pagamento) {
    if (pagamento.distribuicao) return pagamento.distribuicao;
    const saldo = estadoParcela(parcela, pagamento.data, pagamento);
    const valor = centavos(pagamento.valor);
    const rateio = repartirValor(valor, saldo.principal, saldo.juros, saldo.incorporados + (pagamento.legado ? 0 : saldo.encargos));
    return { ...rateio, naoClassificado: valor - rateio.principal - rateio.juros - rateio.encargos };
  }

  const dadosVazios = () => ({ clientes: [], emprestimos: [], tarefas: [], seq: 1 });
  const idValido = id => Number.isSafeInteger(id) && id > 0;
  const valorValido = valor => typeof valor === 'number' && valor >= 0 && Number.isSafeInteger(centavos(valor));
  const unidadeValida = valor => Number.isSafeInteger(valor) && valor >= 0;
  const horaValida = hora => hora == null || (typeof hora === 'string' && Number.isFinite(Date.parse(hora)));

  function normalizarDados(dados) {
    if (!dados || !Array.isArray(dados.clientes) || !Array.isArray(dados.emprestimos)) throw Error('Dados inválidos');
    dados.tarefas ??= [];
    if (!Array.isArray(dados.tarefas)) throw Error('Tarefas inválidas');
    const ids = new Set();
    let proximo = idValido(dados.seq) ? dados.seq : 1;
    function registrar(item) {
      if (!item || !idValido(item.id) || ids.has(item.id)) throw Error('Identificador inválido');
      ids.add(item.id);
      proximo = Math.max(proximo, item.id + 1);
    }
    for (const c of dados.clientes) {
      registrar(c);
      if (typeof c.nome !== 'string') throw Error('Cliente inválido');
    }
    for (const t of dados.tarefas) {
      registrar(t);
      if (typeof t.titulo !== 'string' || typeof t.notas !== 'string' || typeof t.concluida !== 'boolean') throw Error('Tarefa inválida');
      if (t.prazo && !dataValida(t.prazo)) throw Error('Prazo inválido');
      if ((t.clienteId != null && !idValido(t.clienteId)) || (t.contratoId != null && !idValido(t.contratoId))) throw Error('Vínculo inválido');
    }
    const legadas = [];
    for (const e of dados.emprestimos) {
      registrar(e);
      if (!idValido(e.clienteId) || !valorValido(e.valor) || typeof e.taxa !== 'number' || !Number.isFinite(e.taxa) ||
          !Array.isArray(e.parcelas) || e.parcelas.length < 1) throw Error('Contrato inválido');
      e.n = e.parcelas.length;
      if (e.encerramento && (!['cancelamento', 'quitacao', 'parcelamento'].includes(e.encerramento.tipo) ||
          !dataValida(e.encerramento.data) || typeof e.encerramento.motivo !== 'string' ||
          !horaValida(e.encerramento.hora) ||
          (e.encerramento.tipo === 'parcelamento' && !idValido(e.encerramento.novoId)))) throw Error('Encerramento inválido');
      if (e.arquivadoEm && !dataValida(e.arquivadoEm)) throw Error('Arquivamento inválido');
      if (e.origemId != null && !idValido(e.origemId)) throw Error('Origem do acordo inválida');
      e.historico ??= [];
      if (!Array.isArray(e.historico)) throw Error('Histórico do contrato inválido');
      for (const item of e.historico) {
        registrar(item);
        if (!['arquivamento', 'desarquivamento'].includes(item.tipo) || !dataValida(item.data) || !horaValida(item.hora)) {
          throw Error('Histórico do contrato inválido');
        }
      }
      for (const p of e.parcelas) {
        if (!p || !idValido(p.num) || !dataValida(p.venc) || !valorValido(p.valor)) throw Error('Parcela inválida');
        const migrar = p.pagamentos == null && p.pago && valorValido(p.valorPago) && p.valorPago > 0;
        if (migrar) legadas.push(p);
        p.pagamentos ??= [];
        p.reagendamentos ??= [];
        p.ajustes ??= [];
        p.contatos ??= [];
        if (![p.pagamentos, p.reagendamentos, p.ajustes, p.contatos].every(Array.isArray)) throw Error('Histórico inválido');
        if ((p.principal != null || p.encargosIncorporados != null) &&
            (!unidadeValida(p.principal) || !unidadeValida(p.encargosIncorporados ?? 0) ||
              p.principal + (p.encargosIncorporados ?? 0) > centavos(p.valor))) throw Error('Composição da parcela inválida');
        for (const pg of p.pagamentos) {
          registrar(pg);
          if (!dataValida(pg.data) || !valorValido(pg.valor) || pg.valor <= 0 ||
              (pg.estornadoEm && !dataValida(pg.estornadoEm)) || !horaValida(pg.hora) ||
              !horaValida(pg.estornadoEmHora)) throw Error('Pagamento inválido');
          if (pg.distribuicao) {
            const partes = ['principal', 'juros', 'encargos', 'naoClassificado'].map(chave => pg.distribuicao[chave] ?? 0);
            if (!partes.every(unidadeValida) || partes.reduce((soma, valor) => soma + valor, 0) !== centavos(pg.valor)) {
              throw Error('Composição do pagamento inválida');
            }
          }
        }
        for (const r of p.reagendamentos) {
          registrar(r);
          if (![r.data, r.anterior, r.novo].every(dataValida) || !horaValida(r.hora)) throw Error('Reagendamento inválido');
        }
        for (const ajuste of p.ajustes) {
          registrar(ajuste);
          if (!['desconto', 'transferencia', 'cancelamento'].includes(ajuste.motivo) || !dataValida(ajuste.data) ||
              !valorValido(ajuste.valor) || ajuste.valor <= 0 || typeof ajuste.nota !== 'string' ||
              !horaValida(ajuste.hora)) throw Error('Ajuste inválido');
        }
        for (const contato of p.contatos) {
          registrar(contato);
          if (!dataValida(contato.data) || (contato.promessa && !dataValida(contato.promessa)) ||
              (contato.retorno && !dataValida(contato.retorno)) || typeof contato.nota !== 'string' ||
              !horaValida(contato.hora)) throw Error('Contato inválido');
        }
        delete p.pago;
        if (!migrar) {
          delete p.dataPag;
          delete p.valorPago;
        }
      }
      if (e.parcelas.every(p => p.principal == null)) distribuirPrincipal(e);
      if (e.parcelas.some(p => p.principal == null)) throw Error('Composição do contrato incompleta');
    }
    for (const p of legadas) {
      p.pagamentos.push({ id: proximo++, data: dataValida(p.dataPag) ? p.dataPag : p.venc, valor: p.valorPago, legado: true });
      delete p.dataPag;
      delete p.valorPago;
    }
    dados.seq = proximo;
    return dados;
  }

  return { centavos, dataValida, calcularTabela, distribuirPrincipal, repartirValor, estadoParcela, distribuicaoPagamento, dadosVazios, normalizarDados };
})();

if (typeof module !== 'undefined') module.exports = JuristaFinanceiro;
