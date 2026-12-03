/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
const brl = v => (v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dataISO = d => [String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const hojeISO = () => dataISO(new Date());
const fd = iso => iso ? new Date(iso+'T00:00').toLocaleDateString('pt-BR') : '—';
const addMeses = (iso,n) => {
  const d=new Date(iso+'T00:00'), dia=d.getDate();
  d.setMonth(d.getMonth()+n);
  if(d.getDate()!==dia) d.setDate(0);
  return dataISO(d);
};
const dias = (a,b) => Math.round((new Date(b+'T00:00')-new Date(a+'T00:00'))/864e5);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digitos = s => String(s??'').replace(/\D/g,'');
const {centavos,dataValida,calcularTabela,distribuirPrincipal,repartirValor,estadoParcela,distribuicaoPagamento,dadosVazios,normalizarDados}=JuristaFinanceiro;
const agora = () => new Date().toISOString();
function dataHora(data,hora){
  const registro=new Date(hora);
  if(!hora || !Number.isFinite(registro.getTime())) return fd(data);
  const horario=registro.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  return dataISO(registro)===data ? horario : `${fd(data)} (registro em ${horario})`;
}

function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('on'),2500); }
function abrir(id){ $(id).classList.add('on'); }
let cadastroNoEmprestimo=false;
function fechar(id){
  $(id).classList.remove('on');
  if(id==='mCliente' && cadastroNoEmprestimo){
    cadastroNoEmprestimo=false;
    abrir('mEmprestimo');
    ($('eCli').value ? $('eCli') : $('eNovoCliente')).focus();
  }
}
document.querySelectorAll('.modal-bg').forEach(m=>m.addEventListener('click',e=>{ if(e.target===m) fechar(m.id); }));

/* ---------- dados ---------- */
const store = (()=>{ try{ localStorage.setItem('_t','1'); localStorage.removeItem('_t'); return localStorage; }catch{ const m={}; return {getItem:k=>m[k]??null,setItem:(k,v)=>{m[k]=v;}}; } })();
const modoSync=Boolean(document.querySelector('meta[name="juristatech-sync"]'));
let db=modoSync ? dadosVazios() : normalizarDados(JSON.parse(store.getItem('juristatech_db') || 'null') ?? dadosVazios());
function salvar(){
  if(modoSync) agendarSync();
  else store.setItem('juristatech_db',JSON.stringify(db));
  renderTudo();
}
const cliente = id => db.clientes.find(c=>c.id===id) || {nome:'(removido)'};

const posicao = (parcela,data=hojeISO()) => estadoParcela(parcela,data);
const quitada = (parcela,data) => posicao(parcela,data).total===0;
function situacaoEmp(e){
  if(e.encerramento?.tipo==='cancelamento') return 'cancelado';
  if(e.encerramento?.tipo==='parcelamento') return 'renegociado';
  const hoje=hojeISO();
  const abertas=e.parcelas.filter(p=>!quitada(p,hoje));
  if(!abertas.length) return 'quitado';
  return abertas.some(p=>p.venc<hoje) ? 'atraso' : 'aberto';
}
const saldoEmp = (e,hoje=hojeISO()) => e.parcelas.reduce((s,p)=>s+posicao(p,hoje).total,0)/100;
const tagSit = s => ({quitado:'<span class="tag pago">Quitado</span>',atraso:'<span class="tag atraso">Em atraso</span>',aberto:'<span class="tag aberto">Em dia</span>',cancelado:'<span class="tag aberto">Cancelado</span>',renegociado:'<span class="tag aberto">Renegociado</span>',arquivado:'<span class="tag aberto">Arquivado</span>'}[s]);

/* ---------- navegação ---------- */
$('menu').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  const mudou=!b.classList.contains('ativo');
  document.querySelectorAll('.menu button').forEach(x=>{
    x.classList.toggle('ativo',x===b);
    if(x===b) x.setAttribute('aria-current','page');
    else x.removeAttribute('aria-current');
  });
  document.querySelectorAll('.tela').forEach(t=>t.classList.toggle('on',t.id==='t-'+b.dataset.tela));
  if(mudou && matchMedia('(max-width:767px)').matches) window.scrollTo(0,0);
});
const atalhosMobile=$('atalhosMobile');
atalhosMobile.addEventListener('click',evento=>{
  const atalho=evento.target.closest('[data-atalho]')?.dataset.atalho;
  if(!atalho) return;
  atalhosMobile.open=false;
  if(atalho==='novo-cliente') abrirCliente();
  else $(atalho).click();
});
document.addEventListener('click',evento=>{
  if(atalhosMobile.open && !atalhosMobile.contains(evento.target)) atalhosMobile.open=false;
});
$('alertasMobile').addEventListener('click',()=>document.querySelector('#menu [data-tela="cobrancas"]').click());
$('dataHoje').textContent = new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

/* ---------- clientes ---------- */
function formatarCPF(valor){
  return digitos(valor).slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/(\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3}\.\d{3})(\d)/,'$1-$2');
}
function telefoneNacional(valor){
  const numero=digitos(valor);
  return /^55\d{10,11}$/.test(numero) ? numero.slice(2) : numero;
}
function formatarTelefone(valor){
  const numero=telefoneNacional(valor).slice(0,11);
  if(!numero) return '';
  if(numero.length<=2) return '('+numero;
  const corte=numero.length===11 ? 7 : 6;
  return '('+numero.slice(0,2)+') '+numero.slice(2,corte)+(numero.length>corte ? '-'+numero.slice(corte) : '');
}
function aplicarMascara(campo, formatar){
  campo.addEventListener('input',()=>{
    const quantidade=digitos(campo.value.slice(0,campo.selectionStart)).length;
    const noFinal=campo.selectionStart===campo.value.length;
    const valor=formatar(campo.value);
    if(valor===campo.value) return;
    campo.value=valor;
    let posicao=0, vistos=0;
    while(posicao<valor.length && vistos<quantidade){
      if(/\d/.test(valor[posicao])) vistos++;
      posicao++;
    }
    campo.setSelectionRange(noFinal ? valor.length : posicao,noFinal ? valor.length : posicao);
  });
}
aplicarMascara($('cCpf'),formatarCPF);
aplicarMascara($('cTel'),formatarTelefone);

function abrirCliente(id){
  const c = id ? db.clientes.find(x=>x.id===id) : {};
  if(!c) return;
  $('mCliTitulo').textContent = id ? 'Editar cliente' : 'Novo cliente';
  $('cId').value=id||''; $('cNome').value=c.nome||''; $('cCpf').value=formatarCPF(c.cpf); $('cTel').value=formatarTelefone(c.tel); $('cEnd').value=c.end||''; $('cObs').value=c.obs||'';
  abrir('mCliente'); $('cNome').focus();
}
function salvarCliente(){
  const nome=$('cNome').value.trim(); if(!nome){ $('cNome').focus(); return toast('Informe o nome do cliente'); }
  const cpf=formatarCPF($('cCpf').value), tel=formatarTelefone($('cTel').value);
  if(cpf && digitos(cpf).length!==11){ $('cCpf').focus(); return toast('Informe os 11 dígitos do CPF'); }
  if(tel && !/^\d{10,11}$/.test(digitos(tel))){ $('cTel').focus(); return toast('Informe o DDD e o número do telefone'); }
  const dados={nome,cpf,tel,end:$('cEnd').value.trim(),obs:$('cObs').value.trim()};
  let id=+$('cId').value;
  const anterior=db.clientes.find(c=>c.id===id);
  const duplicado=db.clientes.find(c=>c.id!==id && (
    (cpf && cpf!==formatarCPF(anterior?.cpf) && digitos(cpf)===digitos(c.cpf)) ||
    (tel && tel!==formatarTelefone(anterior?.tel) && telefoneNacional(tel)===telefoneNacional(c.tel)) ||
    (nome!==anterior?.nome && nome.localeCompare(c.nome,'pt-BR',{sensitivity:'base'})===0)
  ));
  if(duplicado && !confirm(`Possível cadastro duplicado: ${duplicado.nome}. Salvar mesmo assim?`)) return;
  if(id){
    const existente=db.clientes.find(c=>c.id===id);
    if(!existente) return toast('O cliente foi removido');
    Object.assign(existente,dados);
  }
  else {
    id=db.seq++;
    db.clientes.push({id,criado:hojeISO(),...dados});
  }
  if(cadastroNoEmprestimo) preencherClientesEmp(id);
  fechar('mCliente'); salvar(); toast('Cliente salvo');
}
function excluirCliente(id){
  if(db.emprestimos.some(e=>e.clienteId===id)) return toast('O cadastro está vinculado ao histórico de contratos.');
  if(!confirm('Excluir este cliente?')) return;
  db.clientes=db.clientes.filter(c=>c.id!==id);
  for(const tarefa of db.tarefas.filter(t=>t.clienteId===id)){ delete tarefa.clienteId; delete tarefa.contratoId; }
  salvar(); toast('Cliente excluído');
}
function renderClientes(){
  const q=$('buscaCli').value.toLowerCase().trim();
  const numero=/^[+\d().\s-]+$/.test(q) ? digitos(q) : '';
  const buscaTel=telefoneNacional(numero);
  const lista=db.clientes.filter(c=>{
    return [c.nome,formatarCPF(c.cpf),formatarTelefone(c.tel)].join(' ').toLowerCase().includes(q) ||
      (numero && (digitos(c.cpf).includes(numero) || telefoneNacional(c.tel).includes(buscaTel)));
  }).sort((a,b)=>a.nome.localeCompare(b.nome));
  $('lClientes').innerHTML = lista.length ? lista.map(c=>{
    const emps=db.emprestimos.filter(e=>e.clienteId===c.id);
    const saldo=emps.reduce((s,e)=>s+saldoEmp(e),0);
    const sit = emps.some(e=>situacaoEmp(e)==='atraso') ? 'atraso' : saldo>0 ? 'aberto' : 'quitado';
    return `<tr><td><b>${esc(c.nome)}</b>${c.obs?`<br><span class="muted">${esc(c.obs)}</span>`:''}</td><td>${formatarCPF(c.cpf)||'—'}</td><td>${formatarTelefone(c.tel)||'—'}</td>
      <td>${emps.length}</td><td><b>${brl(saldo)}</b></td><td>${emps.length?tagSit(sit):'<span class="muted">Sem contratos</span>'}</td>
      <td class="acoes-linha"><button class="btn-link" onclick="abrirEmprestimo(${c.id})"><i class="bi bi-plus-lg" aria-hidden="true"></i> Empréstimo</button> · <button class="btn-link" onclick="abrirExtrato(${c.id})">Extrato</button> · <button class="btn-link" onclick="abrirCliente(${c.id})">Editar</button> · <button class="btn-link del" onclick="excluirCliente(${c.id})">Excluir</button></td></tr>`;
  }).join('') : '<tr><td colspan="7" class="vazio">Nenhum cliente cadastrado.</td></tr>';
}

/* ---------- empréstimos ---------- */
function calcEmp(){
  const valor=centavos(Number($('eValor').value))/100, n=+$('eN').value;
  const campoTaxa=$('eTaxa'), taxa=Number(campoTaxa.value);
  const taxaValida=!campoTaxa.validity.badInput && Number.isFinite(taxa) && taxa>=0;
  const quantidadeValida=Number.isInteger(n) && n>=1 && n<=120;
  return {valor,n,taxa,taxaValida,quantidadeValida,tabela:taxaValida ? calcularTabela(valor,taxa,n) : null};
}
function montarParcelas(c, inicio){
  if(!dataValida(inicio) || !c.tabela) return [];
  return Array.from({length:c.n},(_,k)=>({
    num:k+1,
    venc:addMeses(inicio,k),
    valor:(k===c.n-1 ? c.tabela.ultima : c.tabela.regular)/100,
    pagamentos:[],
    reagendamentos:[]
  }));
}
let parcelasPrevistas=[], mesPrevisao='', diaPrevisao='';
function atualizarSim(){
  const c=calcEmp();
  parcelasPrevistas=montarParcelas(c,$('eVenc').value);
  const tabela=c.tabela;
  $('sParc').textContent=tabela?brl(tabela.regular/100):'—';
  $('sTot').textContent=tabela?brl(tabela.total/100):'—';
  $('sJur').textContent=tabela?brl(tabela.juros/100):'—';
  $('sFim').textContent=fd(parcelasPrevistas.at(-1)?.venc);
  $('sAjuste').hidden=!tabela || tabela.regular===tabela.ultima;
  $('sAjuste').textContent=tabela ? `Última parcela com ajuste de centavos: ${brl(tabela.ultima/100)}` : '';
  renderPrevisao();
}
function sincronizarVencimentoPrevisao(){
  diaPrevisao=$('eVenc').value || $('eData').value || hojeISO();
  mesPrevisao=diaPrevisao.slice(0,7);
  atualizarSim();
}
['eValor','eTaxa','eN'].forEach(id=>$(id).addEventListener('input',atualizarSim));
$('eVenc').addEventListener('input',sincronizarVencimentoPrevisao);
$('eData').addEventListener('input',()=>{ $('eVenc').min=$('eData').value; });
function preencherClientesEmp(cliId){
  const clientes=db.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome));
  const seletor=$('eCli');
  seletor.innerHTML=clientes.length
    ? clientes.map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')
    : '<option value="">Sem clientes</option>';
  if(clientes.some(c=>c.id===cliId)) seletor.value=cliId;
  $('eSemClientes').hidden=clientes.length>0;
  if(clientes.length) seletor.removeAttribute('aria-describedby');
  else seletor.setAttribute('aria-describedby','eSemClientes');
}
$('eNovoCliente').addEventListener('click',()=>{
  cadastroNoEmprestimo=true;
  fechar('mEmprestimo');
  abrirCliente();
});
function abrirEmprestimo(cliId){
  preencherClientesEmp(cliId);
  $('eData').value=hojeISO(); $('eVenc').value=addMeses(hojeISO(),1); $('eObs').value='';
  $('eVenc').min=$('eData').value;
  sincronizarVencimentoPrevisao(); abrir('mEmprestimo');
}
function salvarEmprestimo(){
  const clienteId=+$('eCli').value;
  if(!db.clientes.some(c=>c.id===clienteId)){
    $('eNovoCliente').focus();
    return toast('Cadastre um cliente para registrar o empréstimo');
  }
  const c=calcEmp(); if(c.valor<=0) return toast('Informe o valor');
  if(!c.quantidadeValida) return toast('Informe de 1 a 120 parcelas inteiras');
  if(!c.taxaValida){ $('eTaxa').focus(); return toast('Informe uma taxa de juros igual ou superior a zero'); }
  if(!c.tabela) return toast('Verifique o valor, a taxa e a quantidade de parcelas. Cada parcela deve ter ao menos R$ 0,01.');
  const data=$('eData').value, vencimento=$('eVenc').value;
  if(!dataValida(data)){ $('eData').focus(); return toast('Informe a data do empréstimo'); }
  if(!dataValida(vencimento)){ $('eVenc').focus(); return toast('Informe a data do primeiro pagamento'); }
  if(vencimento<data){ $('eVenc').focus(); return toast('O primeiro pagamento deve ser na data do empréstimo ou depois.'); }
  const parcelas=montarParcelas(c,vencimento);
  if(parcelas.some(p=>!dataValida(p.venc))) return toast('Verifique o período do parcelamento');
  const contrato={id:db.seq++,clienteId,valor:c.valor,taxa:c.taxa,n:c.n,data,hora:agora(),obs:$('eObs').value.trim(),parcelas};
  distribuirPrincipal(contrato);
  db.emprestimos.push(contrato);
  fechar('mEmprestimo'); salvar(); toast('Empréstimo registrado');
}
function renderEmprestimos(){
  const q=$('buscaEmp').value.toLowerCase(), f=$('filtroEmp').value;
  const lista=db.emprestimos.filter(e=>cliente(e.clienteId).nome.toLowerCase().includes(q) &&
    (f==='arquivado' ? e.arquivadoEm : !e.arquivadoEm && (!f||situacaoEmp(e)===f))).sort((a,b)=>b.id-a.id);
  $('lEmprestimos').innerHTML = lista.length ? lista.map(e=>{
    const pagas=e.parcelas.filter(p=>quitada(p)).length;
    return `<tr><td>#${e.id}</td><td><b>${esc(cliente(e.clienteId).nome)}</b><br><span class="muted">${fd(e.data)}</span></td><td>${brl(e.valor)}</td><td>${e.taxa}% a.m.</td>
      <td>${pagas}/${e.n} × ${brl(e.parcelas[0].valor)}</td><td><div class="progresso"><i style="width:${pagas/e.n*100}%"></i></div></td>
      <td><b>${brl(saldoEmp(e))}</b></td><td>${tagSit(e.arquivadoEm?'arquivado':situacaoEmp(e))}</td><td><button class="btn btn-verde btn-sm" onclick="detalhe(${e.id})">Abrir</button></td></tr>`;
  }).join('') : '<tr><td colspan="9" class="vazio">Nenhum empréstimo encontrado.</td></tr>';
}
function detalhe(id){
  const e=db.emprestimos.find(x=>x.id===id); if(!e) return;
  const hoje=hojeISO();
  const recebido=e.parcelas.reduce((s,p)=>s+posicao(p,hoje).recebido,0)/100;
  $('dTitulo').textContent=`Contrato #${e.id} — ${cliente(e.clienteId).nome}`;
  $('dSub').textContent=`Emprestado em ${fd(e.data)} · ${brl(e.valor)} a ${e.taxa}% a.m. em ${e.n}x${e.obs?' · '+e.obs:''}`;
  if(e.origemId) $('dSub').textContent=`Acordo em ${fd(e.data)} · ${e.n} parcelas, sem novos juros${e.obs?' · '+e.obs:''}`;
  $('dSituacao').innerHTML=tagSit(situacaoEmp(e))+(e.arquivadoEm?' '+tagSit('arquivado'):'')+
    (e.origemId?` <button type="button" class="btn-link" onclick="detalhe(${e.origemId})">Contrato original #${e.origemId}</button>`:'')+
    (e.encerramento?.novoId?` <button type="button" class="btn-link" onclick="detalhe(${e.encerramento.novoId})">Acordo #${e.encerramento.novoId}</button>`:'')+
    (e.encerramento?`<p class="muted">${esc(e.encerramento.motivo)} · ${esc(dataHora(e.encerramento.data,e.encerramento.hora))}</p>`:'');
  $('dResumo').innerHTML=`<div><small>${e.origemId?'Principal renegociado':'Valor emprestado'}</small><b>${brl(e.valor)}</b></div><div><small>Total do contrato</small><b>${brl(e.parcelas.reduce((s,p)=>s+p.valor,0))}</b></div><div><small>Recebido</small><b>${brl(recebido)}</b></div><div><small>Saldo</small><b>${brl(saldoEmp(e))}</b></div>`;
  $('dParcelas').innerHTML=e.parcelas.map((p,i)=>{
    const saldo=posicao(p,hoje);
    const st=tagParcela(p,saldo,hoje,e);
    const anterior=p.reagendamentos.at(-1)?.anterior;
    const acoes=saldo.total && !e.encerramento && !e.arquivadoEm ? `<button class="btn btn-verde btn-sm" onclick="pagar(${e.id},${i})">Receber</button> <button class="btn-link" onclick="reagendar(${e.id},${i})">Reagendar</button> <button class="btn-link" onclick="abrirContato(${e.id},${i})">Contato</button>` : '';
    return `<tr><td>${p.num}/${e.n}</td><td>${fd(p.venc)}${anterior?`<br><span class="muted">Era ${fd(anterior)}</span>`:''}</td><td>${brl(p.valor)}</td><td>${st}</td><td>${brl(saldo.recebido/100)}</td><td>${brl(saldo.total/100)}</td>
      <td class="acoes-linha">${acoes} <button class="btn-link" onclick="abrirExtrato(${e.clienteId},${e.id},${i})">Histórico</button></td></tr>`;
  }).join('');
  const emAberto=saldoEmp(e,hoje)>0 && !e.encerramento && !e.arquivadoEm;
  $('dHistorico').onclick=()=>abrirExtrato(e.clienteId,id);
  $('dAcordo').hidden=$('dCancelar').hidden=!emAberto;
  $('dAcordo').onclick=()=>abrirAcordo(id);
  $('dCancelar').onclick=()=>abrirAcordo(id,true);
  $('dArquivar').hidden=emAberto;
  $('dArquivar').textContent=e.arquivadoEm?'Desarquivar':'Arquivar';
  $('dArquivar').onclick=()=>{
    const tipo=e.arquivadoEm?'desarquivamento':'arquivamento';
    if(e.arquivadoEm) delete e.arquivadoEm;
    else e.arquivadoEm=hojeISO();
    (e.historico ??= []).push({id:db.seq++,tipo,data:hojeISO(),hora:agora()});
    salvar(); detalhe(id); toast(tipo==='arquivamento'?'Contrato arquivado':'Contrato desarquivado');
  };
  abrir('mDetalhe');
}
function tagParcela(p,saldo,hoje,e){
  if(!saldo.total){
    if(e?.encerramento?.tipo==='cancelamento' && p.ajustes?.some(a=>a.motivo==='cancelamento')) return tagSit('cancelado');
    if(e?.encerramento?.tipo==='parcelamento' && p.ajustes?.some(a=>a.motivo==='transferencia'||a.motivo==='desconto')) return tagSit('renegociado');
    return '<span class="tag pago">Quitada</span>';
  }
  const prefixo=saldo.recebido ? 'Parcial · ' : '';
  if(p.venc<hoje) return `<span class="tag atraso">${prefixo}Em atraso</span>`;
  if(p.venc===hoje) return `<span class="tag hoje">${prefixo}Vence hoje</span>`;
  return `<span class="tag aberto">${prefixo}A vencer</span>`;
}

function novoPagamento(id,data,valor,saldo,hora=agora()){
  return {id,data,hora,valor:valor/100,distribuicao:repartirValor(valor,saldo.principal,saldo.juros,saldo.encargos+saldo.incorporados)};
}

function pagar(eid,i){
  const e=db.emprestimos.find(x=>x.id===eid), p=e?.parcelas[i];
  const hoje=hojeISO();
  if(!p || e.encerramento || e.arquivadoEm || quitada(p,hoje)) return;
  const ultimaData=[...p.pagamentos.filter(pg=>!pg.estornadoEm),...(p.ajustes??[])].map(pg=>pg.data).sort().at(-1);
  const minima=[e.data,ultimaData].filter(dataValida).sort().at(-1) || '';
  $('pgInfo').textContent=`${cliente(e.clienteId).nome} · Parcela ${p.num}/${e.n} · vencimento ${fd(p.venc)}`;
  $('pgData').min=minima; $('pgData').max=hoje; $('pgData').value=hoje;
  $('pgValor').value='';
  let sugerido='';
  const dataAceita=data=>dataValida(data) && data>=minima && data<=hoje;
  function atualizarSaldo(){
    const data=$('pgData').value;
    if(!dataAceita(data)){
      $('pgSaldo').textContent='Escolha uma data entre o último lançamento ou o início do contrato e hoje.';
      return;
    }
    const saldo=posicao(p,data);
    const novoSugerido=(saldo.total/100).toFixed(2);
    if(!$('pgValor').value || $('pgValor').value===sugerido) $('pgValor').value=novoSugerido;
    sugerido=novoSugerido;
    $('pgSaldo').textContent=`Saldo na data: ${brl(saldo.total/100)} · Encargos: ${brl(saldo.encargos/100)}. É possível registrar um pagamento parcial.`;
  }
  $('pgData').oninput=atualizarSaldo;
  atualizarSaldo();
  $('pgOk').onclick=()=>{
    const data=$('pgData').value;
    if(!dataAceita(data)){ $('pgData').focus(); return toast('Informe uma data de pagamento válida'); }
    const valor=centavos(Number($('pgValor').value));
    const saldo=posicao(p,data);
    if(!Number.isSafeInteger(valor) || valor<=0 || valor>saldo.total){
      $('pgValor').focus();
      return toast(`Informe um valor entre R$ 0,01 e ${brl(saldo.total/100)}`);
    }
    p.pagamentos.push(novoPagamento(db.seq++,data,valor,saldo));
    fechar('mPagar'); salvar(); if($('mDetalhe').classList.contains('on')) detalhe(eid); toast('Pagamento registrado');
  };
  abrir('mPagar');
}
function estornar(eid,i,pagamentoId){
  const e=db.emprestimos.find(x=>x.id===eid), p=e?.parcelas[i];
  const pagamento=p?.pagamentos.find(pg=>pg.id===pagamentoId);
  if(!pagamento || pagamento.estornadoEm) return;
  if(e.encerramento || e.arquivadoEm) return toast('Este contrato precisa estar aberto para estornar pagamentos.');
  if(!confirm('Estornar este pagamento?')) return;
  pagamento.estornadoEm=hojeISO();
  pagamento.estornadoEmHora=agora();
  salvar(); if($('mDetalhe').classList.contains('on')) detalhe(eid); toast('Pagamento estornado');
}
function reagendar(eid,i){
  const e=db.emprestimos.find(x=>x.id===eid), p=e?.parcelas[i];
  const hoje=hojeISO();
  if(!p || e.encerramento || e.arquivadoEm || quitada(p,hoje)) return;
  const minima=e.data>hoje ? e.data : hoje;
  $('rgInfo').textContent=`${cliente(e.clienteId).nome} · Parcela ${p.num}/${e.n} · vencimento atual em ${fd(p.venc)}`;
  $('rgData').min=minima; $('rgData').value=p.venc>=minima ? p.venc : minima;
  $('rgMotivo').value='';
  $('rgOk').onclick=()=>{
    const novo=$('rgData').value;
    if(!dataValida(novo) || novo<minima || novo===p.venc){
      $('rgData').focus();
      return toast('Escolha um novo vencimento a partir de '+fd(minima));
    }
    p.reagendamentos.push({id:db.seq++,data:hoje,hora:agora(),anterior:p.venc,novo,motivo:$('rgMotivo').value.trim()});
    p.venc=novo;
    fechar('mReagendar'); salvar(); detalhe(eid); toast('Vencimento atualizado');
  };
  abrir('mReagendar');
}

/* ---------- acordos e cancelamentos ---------- */
function abrirAcordo(id,cancelando=false){
  const contrato=db.emprestimos.find(e=>e.id===id);
  if(!contrato || contrato.encerramento || contrato.arquivadoEm || !saldoEmp(contrato)) return;
  $('acTitulo').textContent=cancelando?'Cancelar contrato':'Registrar acordo';
  $('acCampos').hidden=cancelando;
  $('acSalvar').textContent=cancelando?'Confirmar cancelamento':'Confirmar acordo';
  $('acTipo').value='desconto';
  $('acDesconto').value='0';
  $('acQuantidade').value='2';
  $('acVencimento').min=hojeISO();
  $('acVencimento').value=addMeses(hojeISO(),1);
  $('acMotivo').value='';

  function calcular(){
    const hoje=hojeISO();
    const tipo=cancelando?'cancelamento':$('acTipo').value;
    const total=centavos(saldoEmp(contrato,hoje));
    const desconto=cancelando?0:centavos(Number($('acDesconto').value));
    const restante=total-desconto;
    const quantidade=Number($('acQuantidade').value);
    const primeiro=$('acVencimento').value;
    const tabela=tipo==='parcelamento'?calcularTabela(restante/100,0,quantidade):null;
    const parcelas=tabela && quantidade>=2 && dataValida(primeiro) && primeiro>=hoje
      ? montarParcelas({tabela,n:quantidade},primeiro) : [];
    return {hoje,tipo,total,desconto,restante,parcelas};
  }
  function mostrarPrevia(){
    const {tipo,total,restante,parcelas}=calcular();
    $('acParcelamento').hidden=tipo!=='parcelamento';
    $('acQuantidade').disabled=$('acVencimento').disabled=tipo!=='parcelamento';
    let texto=`Saldo atualizado: ${brl(total/100)}.`;
    if(tipo==='cancelamento') texto+=' O saldo em aberto será baixado e os pagamentos anteriores serão preservados.';
    if(tipo==='desconto') texto+=` Saldo após desconto: ${brl(restante/100)}.`;
    if(tipo==='quitacao') texto+=` Valor recebido hoje: ${brl(restante/100)}.`;
    if(tipo==='parcelamento'){
      texto+=` Saldo a reparcelar sem novos juros: ${brl(restante/100)}.`;
      if(parcelas.length) texto+=` ${parcelas.length} parcelas de ${brl(parcelas[0].valor)}, última de ${brl(parcelas.at(-1).valor)}.`;
    }
    $('acPrevia').textContent=texto;
  }
  $('acForm').oninput=mostrarPrevia;
  $('acForm').onsubmit=evento=>{
    evento.preventDefault();
    const {hoje,tipo,total,desconto,parcelas}=calcular();
    const motivo=$('acMotivo').value.trim();
    if(!motivo){ $('acMotivo').focus(); return toast('Informe o motivo.'); }
    if(!total || !Number.isSafeInteger(desconto) || desconto<0 || desconto>total || (tipo==='desconto' && desconto===0)){
      return toast('Informe um desconto válido para o saldo atual.');
    }
    if(tipo==='parcelamento' && (!parcelas.length || parcelas.some(p=>!dataValida(p.venc)))){
      return toast('Informe de 2 a 120 parcelas com primeiro vencimento a partir de hoje. Cada parcela precisa ter pelo menos R$ 0,01.');
    }
    if(contrato.data>hoje) return toast('Aguarde a data de início do contrato para registrar a operação.');
    let proximo=db.seq;
    const hora=agora(), copia=structuredClone(contrato);
    let descontoDisponivel=desconto;
    const transferido={principal:0,juros:0,encargos:0};
    const ordenadas=copia.parcelas.slice().sort((a,b)=>a.venc.localeCompare(b.venc)||a.num-b.num);
    function ajustar(p,valor,causa){
      (p.ajustes ??= []).push({id:proximo++,data:hoje,hora,valor:valor/100,motivo:causa,nota:motivo});
    }
    for(const p of ordenadas){
      let saldo=posicao(p,hoje);
      const reducao=Math.min(saldo.total,descontoDisponivel);
      if(reducao){
        ajustar(p,reducao,'desconto');
        descontoDisponivel-=reducao;
        saldo=posicao(p,hoje);
      }
      if(!saldo.total) continue;
      if(tipo==='quitacao') p.pagamentos.push(novoPagamento(proximo++,hoje,saldo.total,saldo,hora));
      if(tipo==='cancelamento') ajustar(p,saldo.total,'cancelamento');
      if(tipo==='parcelamento'){
        transferido.principal+=saldo.principal;
        transferido.juros+=saldo.juros;
        transferido.encargos+=saldo.encargos+saldo.incorporados;
        ajustar(p,saldo.total,'transferencia');
      }
    }
    if(tipo!=='desconto') copia.encerramento={tipo,motivo,data:hoje,hora};
    let novo;
    if(tipo==='parcelamento'){
      const principal=transferido.principal;
      for(const p of parcelas){
        const parte=repartirValor(centavos(p.valor),transferido.principal,transferido.juros,transferido.encargos);
        p.principal=parte.principal;
        p.encargosIncorporados=parte.encargos;
        for(const chave of Object.keys(transferido)) transferido[chave]-=parte[chave];
      }
      novo={id:proximo++,clienteId:copia.clienteId,valor:principal/100,taxa:0,n:parcelas.length,data:hoje,hora,
        obs:motivo,origemId:id,parcelas};
      copia.encerramento.novoId=novo.id;
    }
    Object.assign(contrato,copia);
    if(novo) db.emprestimos.push(novo);
    db.seq=proximo;
    fechar('mAcordo');
    salvar();
    detalhe(id);
    toast(cancelando?'Contrato cancelado. Histórico preservado.':'Acordo registrado.');
  };
  mostrarPrevia();
  abrir('mAcordo');
  (cancelando?$('acMotivo'):$('acTipo')).focus();
}

/* ---------- cobranças ---------- */
function pendentes(hoje=hojeISO()){
  const out=[];
  db.emprestimos.forEach(e=>e.parcelas.forEach((p,i)=>{
    const saldo=posicao(p,hoje);
    if(saldo.total && !e.encerramento && !e.arquivadoEm) out.push({e,p,i,saldo});
  }));
  return out;
}
function renderCobrancas(){
  const hoje=hojeISO();
  const faixa=$('cobDias').value, acompanhamento=$('cobRetorno').value;
  const minimo=centavos(Number($('cobValor').value));
  const lista=pendentes(hoje).map(x=>({...x,contato:x.p.contatos?.at(-1),atraso:dias(x.p.venc,hoje)})).filter(({p,saldo,contato,atraso})=>{
    const retorno=contato?.retorno || contato?.promessa;
    if(p.venc>hoje && !contato) return false;
    if(saldo.total<minimo) return false;
    if((faixa==='0' && atraso>0) || (faixa==='1' && (atraso<1 || atraso>7)) ||
       (faixa==='8' && (atraso<8 || atraso>30)) || (faixa==='31' && atraso<31)) return false;
    return acompanhamento==='pendente' ? retorno && retorno<=hoje :
      acompanhamento==='promessa' ? Boolean(contato?.promessa) : acompanhamento!=='sem' || !contato;
  }).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  $('lCobrancas').innerHTML = lista.length ? lista.map(({e,p,i,saldo,contato,atraso})=>{
    const c=cliente(e.clienteId);
    const tel=telefoneNacional(c.tel);
    const msg=encodeURIComponent(`Olá, ${c.nome}! A parcela ${p.num}/${e.n} tem saldo de ${brl(saldo.total/100)} e vencimento em ${fd(p.venc)}. Qualquer dúvida, estou à disposição.`);
    const retorno=contato?.retorno || contato?.promessa;
    const registro=contato?`Contato em ${fd(contato.data)}${contato.promessa?`<br>Promessa ${fd(contato.promessa)}`:''}
      ${retorno?`<br><span class="tag ${retorno<=hoje?'atraso':'aberto'}">Retorno ${fd(retorno)}</span>`:''}`:'Sem contato';
    return `<tr><td><b>${esc(c.nome)}</b><br><span class="muted">${formatarTelefone(c.tel)||'sem telefone'}</span></td><td>#${e.id}</td><td>${p.num}/${e.n}</td><td>${fd(p.venc)}</td>
      <td>${atraso<0?'A vencer':atraso===0?'<span class="tag hoje">Hoje</span>':`<span class="tag atraso">${atraso} dias</span>`}</td><td>${brl(saldo.saldo/100)}</td><td>${brl(saldo.encargos/100)}</td><td><b>${brl(saldo.total/100)}</b></td><td>${registro}</td>
      <td class="acoes-linha">${/^\d{10,11}$/.test(tel)?`<a class="btn-link" target="_blank" rel="noopener" href="https://wa.me/55${tel}?text=${msg}">WhatsApp</a> · `:''}<button class="btn-link" onclick="abrirContato(${e.id},${i})">Contato</button> · <button class="btn btn-verde btn-sm" onclick="pagar(${e.id},${i})">Receber</button></td></tr>`;
  }).join('') : '<tr><td colspan="10" class="vazio">Nenhuma cobrança corresponde aos filtros.</td></tr>';
}

['cobDias','cobValor','cobRetorno'].forEach(id=>$(id).addEventListener('input',renderCobrancas));

function abrirContato(id,indice){
  const e=db.emprestimos.find(contrato=>contrato.id===id), p=e?.parcelas[indice];
  if(!p || e.encerramento || e.arquivadoEm || quitada(p)) return;
  $('coSub').textContent=`${cliente(e.clienteId).nome} · Contrato #${id} · Parcela ${p.num}/${e.n}`;
  $('coNota').value=$('coPromessa').value=$('coRetorno').value='';
  $('coPromessa').min=$('coRetorno').min=hojeISO();
  $('coHistorico').innerHTML=(p.contatos??[]).slice().reverse().map(c=>`<li><b>${esc(dataHora(c.data,c.hora))}</b> · ${esc(c.nota)}
    ${c.promessa?` · Promessa em ${fd(c.promessa)}`:''}${c.retorno?` · Retorno em ${fd(c.retorno)}`:''}</li>`).join('') ||
    '<li class="muted">Nenhum contato registrado.</li>';
  $('coForm').onsubmit=evento=>{
    evento.preventDefault();
    const data=hojeISO(), nota=$('coNota').value.trim(), promessa=$('coPromessa').value, retorno=$('coRetorno').value;
    if(!nota){ $('coNota').focus(); return toast('Informe o resultado do contato.'); }
    if([promessa,retorno].some(d=>d && (!dataValida(d) || d<data))) return toast('Use datas a partir de hoje.');
    (p.contatos ??= []).push({id:db.seq++,data,hora:agora(),nota,promessa,retorno});
    fechar('mContato');
    salvar();
    toast('Contato registrado.');
  };
  abrir('mContato');
  $('coNota').focus();
}

/* ---------- calendários ---------- */
const nomeMes = mes => new Date(mes+'-01T00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
const deslocarMes = (mes,passo) => addMeses(mes+'-01',passo).slice(0,7);
const nomesSemana = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

function desenharCalendario(elemento, mes, selecionado, eventos){
  const inicio=new Date(mes+'-01T00:00');
  const fim=new Date(deslocarMes(mes,1)+'-01T00:00');
  fim.setDate(0);
  const hoje=hojeISO();
  const porDia=new Map();
  for(const evento of eventos){
    if(!porDia.has(evento.data)) porDia.set(evento.data,[]);
    porDia.get(evento.data).push(evento);
  }
  const diasCalendario=Array.from({length:fim.getDate()},(_,indice)=>{
    const dia=indice+1, data=mes+'-'+String(dia).padStart(2,'0');
    const itens=porDia.get(data)||[];
    const venc=new Set(itens.filter(evento=>evento.p.venc===data).map(evento=>evento.p)).size;
    const pag=itens.filter(evento=>evento.tipo==='pagamento').length;
    const rotulo=[fd(data),venc && `${venc} ${venc===1?'vencimento':'vencimentos'}`,pag && `${pag} ${pag===1?'pagamento':'pagamentos'}`].filter(Boolean).join(', ');
    const marcadores=(venc?'<i class="bi bi-calendar-event" aria-hidden="true"></i>':'')+(pag?'<i class="bi bi-check-circle" aria-hidden="true"></i>':'');
    return `<button type="button" class="calendario-dia${itens.length?' tem-eventos':''}" data-dia="${data}" aria-label="${rotulo}" aria-pressed="${data===selecionado}"${data===hoje?' aria-current="date"':''}><span>${dia}</span><span class="calendario-marcadores">${marcadores}</span></button>`;
  });
  elemento.innerHTML=nomesSemana.map(dia=>`<span class="calendario-semana" aria-hidden="true">${dia}</span>`).join('')+
    '<span aria-hidden="true"></span>'.repeat(inicio.getDay())+diasCalendario.join('');
  return porDia.get(selecionado)||[];
}

function vincularSelecaoCalendario(elemento, selecionar){
  elemento.addEventListener('click',evento=>{
    const dia=evento.target.closest('button[data-dia]')?.dataset.dia;
    if(!dia) return;
    selecionar(dia);
    elemento.querySelector('button[aria-pressed="true"]')?.focus();
  });
}

const controlePrevisao=Array.from(document.querySelectorAll('[data-mes-previsao]'));
function renderPrevisao(){
  const eventos=parcelasPrevistas.filter(p=>p.venc.startsWith(mesPrevisao)).map(p=>({data:p.venc,tipo:'vencimento',p}));
  if(!diaPrevisao.startsWith(mesPrevisao)) diaPrevisao=eventos[0]?.data || mesPrevisao+'-01';
  $('mesAgendaEmp').textContent=nomeMes(mesPrevisao);
  const eventosDia=desenharCalendario($('calendarioEmp'),mesPrevisao,diaPrevisao,eventos);
  const parcela=eventosDia[0]?.p;
  $('diaAgendaEmp').textContent=parcela
    ? `${fd(diaPrevisao)} · Parcela ${parcela.num}/${parcelasPrevistas.length} · ${brl(parcela.valor)}`
    : `${fd(diaPrevisao)} · Sem vencimento previsto.`;
}
controlePrevisao.forEach(botao=>botao.addEventListener('click',()=>{
  mesPrevisao=deslocarMes(mesPrevisao,+botao.dataset.mesPrevisao);
  renderPrevisao();
}));
vincularSelecaoCalendario($('calendarioEmp'),dia=>{ diaPrevisao=dia; renderPrevisao(); });
$('definirDataPagamento').addEventListener('click',()=>{
  if(diaPrevisao<$('eData').value) return toast('O primeiro pagamento deve ser na data do empréstimo ou depois.');
  $('eVenc').value=diaPrevisao;
  sincronizarVencimentoPrevisao();
  toast(`Primeiro pagamento definido para ${fd($('eVenc').value)}`);
});

/* ---------- recebimentos ---------- */
let diaAgendaRec='';
const mesRecebimentos = () => $('filtroMes').value || hojeISO().slice(0,7);
const contratosRecebimentos = () => db.emprestimos.filter(e=>!$('filtroClienteRec').value || String(e.clienteId)===$('filtroClienteRec').value);

function renderAgendaRec(contratos){
  const mes=mesRecebimentos(), hoje=hojeISO(), eventos=[];
  for(const e of contratos){
    for(const p of e.parcelas){
      const saldo=posicao(p,hoje);
      const pagamentos=p.pagamentos.filter(pg=>!pg.estornadoEm);
      for(const pg of pagamentos){
        if(pg.data.startsWith(mes)) eventos.push({data:pg.data,tipo:'pagamento',e,p,pg,saldo});
      }
      const baixaSemRecebimento=p.ajustes?.some(a=>a.motivo==='transferencia'||a.motivo==='cancelamento');
      if(!baixaSemRecebimento && p.venc.startsWith(mes) && (saldo.total || !pagamentos.some(pg=>pg.data===p.venc))) {
        eventos.push({data:p.venc,tipo:'vencimento',e,p,saldo});
      }
    }
  }
  if(!diaAgendaRec.startsWith(mes)){
    diaAgendaRec=hoje.startsWith(mes) ? hoje : (eventos.map(evento=>evento.data).sort()[0] || mes+'-01');
  }
  $('mesAgendaRec').textContent=nomeMes(mes);
  $('diaAgendaRec').textContent=fd(diaAgendaRec);
  const itens=desenharCalendario($('calendarioRec'),mes,diaAgendaRec,eventos);
  $('lAgendaRec').innerHTML=itens.length ? itens.map(({e,p,pg,saldo})=>{
    const status=pg?'<span class="tag pago">Pagamento</span>':tagParcela(p,saldo,hoje);
    const valor=pg?.valor ?? (saldo.total ? saldo.total/100 : p.valor);
    return `<tr><td>${esc(cliente(e.clienteId).nome)}</td><td>#${e.id}</td><td>${p.num}/${e.n}</td><td>${status}</td><td>${fd(p.venc)}</td><td>${fd(pg?.data)}</td><td><b>${brl(valor)}</b></td></tr>`;
  }).join('') : '<tr><td colspan="7" class="vazio">Sem vencimentos ou pagamentos neste dia.</td></tr>';
}

function renderHistoricoRec(contratos){
  const mes=$('filtroMes').value; const lista=[];
  contratos.forEach(e=>e.parcelas.forEach((p,i)=>p.pagamentos.forEach(pg=>{
    if(!mes || pg.data.startsWith(mes) || pg.estornadoEm?.startsWith(mes)) lista.push({e,p,i,pg});
  })));
  lista.sort((a,b)=>b.pg.data.localeCompare(a.pg.data) || b.pg.id-a.pg.id);
  $('lRecebimentos').innerHTML = lista.length ? lista.map(({e,p,i,pg})=>{
    const botaoEstorno=e.encerramento||e.arquivadoEm ? '' : ` · <button class="btn-link del" onclick="estornar(${e.id},${i},${pg.id})">Estornar</button>`;
    const acoes=pg.estornadoEm ? `<span class="tag atraso">Estornado em ${fd(pg.estornadoEm)}</span>`
      : `<button class="btn-link" onclick="abrirRecibo(${e.id},${i},${pg.id})">Recibo</button>${botaoEstorno}`;
    return `<tr><td>${fd(pg.data)}</td><td><b>${esc(cliente(e.clienteId).nome)}</b></td><td>#${e.id}</td><td>${p.num}/${e.n}</td><td><b>${brl(pg.valor)}</b></td><td class="acoes-linha">${acoes}</td></tr>`;
  }).join('')
    : '<tr><td colspan="6" class="vazio">Nenhum recebimento no período.</td></tr>';
  const total=lista.reduce((s,{pg})=>{
    const valor=centavos(pg.valor);
    if(!mes) return s+(pg.estornadoEm ? 0 : valor);
    return s+(pg.data.startsWith(mes)?valor:0)-(pg.estornadoEm?.startsWith(mes)?valor:0);
  },0);
  $('totRec').textContent=brl(total/100);
}
function renderRecebimentos(){
  const filtro=$('filtroClienteRec'), selecionado=filtro.value;
  filtro.innerHTML='<option value="">Todos os clientes</option>'+db.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
  filtro.value=db.clientes.some(c=>String(c.id)===selecionado) ? selecionado : '';
  const contratos=contratosRecebimentos();
  renderAgendaRec(contratos);
  renderHistoricoRec(contratos);
  $('tituloHistoricoRec').textContent=$('filtroMes').value ? 'Histórico de pagamentos do mês' : 'Histórico de pagamentos';
}
$('filtroMes').addEventListener('change',renderRecebimentos);
$('filtroClienteRec').addEventListener('change',renderRecebimentos);
$('limparMesRec').addEventListener('click',()=>{
  $('filtroMes').value='';
  diaAgendaRec='';
  renderRecebimentos();
});
document.querySelectorAll('[data-mes-agenda]').forEach(botao=>botao.addEventListener('click',()=>{
  $('filtroMes').value=deslocarMes(mesRecebimentos(),+botao.dataset.mesAgenda);
  renderRecebimentos();
}));
vincularSelecaoCalendario($('calendarioRec'),dia=>{ diaAgendaRec=dia; renderAgendaRec(contratosRecebimentos()); });

/* ---------- painel ---------- */
function renderPainel(){
  const hoje=hojeISO(); const em7=new Date(hoje+'T00:00'); em7.setDate(em7.getDate()+7); const em7s=dataISO(em7);
  const pend=pendentes(hoje);
  const atr=pend.filter(x=>x.p.venc<hoje).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  const nAtraso=atr.length;
  const capital=db.emprestimos.reduce((s,e)=>s+(e.origemId?0:centavos(e.valor)),0);
  const recebido=db.emprestimos.reduce((s,e)=>s+e.parcelas.reduce((t,p)=>t+posicao(p,hoje).recebido,0),0);
  const receber=pend.reduce((s,x)=>s+x.saldo.total,0), atraso=atr.reduce((s,x)=>s+x.saldo.total,0);
  $('kCapital').textContent=brl(capital/100); $('kRecebido').textContent=brl(recebido/100); $('kReceber').textContent=brl(receber/100); $('kAtraso').textContent=brl(atraso/100);
  $('bAtraso').hidden=!nAtraso; $('bAtraso').textContent=nAtraso;
  $('pontoAlertaMobile').hidden=!nAtraso;
  $('alertasMobile').setAttribute('aria-label',nAtraso ? `Ver cobranças (${nAtraso} em atraso)` : 'Ver cobranças');
  const prox=pend.filter(x=>x.p.venc>=hoje && x.p.venc<=em7s).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  const linha=(x,col)=>`<tr style="cursor:pointer" onclick="detalhe(${x.e.id})"><td><b>${esc(cliente(x.e.clienteId).nome)}</b></td><td>${x.p.num}/${x.e.n}</td><td>${col}</td><td>${brl(x.saldo.total/100)}</td></tr>`;
  $('pProximos').innerHTML = prox.length ? prox.map(x=>linha(x, x.p.venc===hoje?'<span class="tag hoje">Hoje</span>':fd(x.p.venc))).join('') : '<tr><td colspan="4" class="vazio"><i class="bi bi-calendar4 mobile-icone" aria-hidden="true"></i>Nada vence nos próximos 7 dias.</td></tr>';
  $('pAtrasos').innerHTML = atr.length ? atr.map(x=>linha(x,`<span class="tag atraso">${dias(x.p.venc,hoje)}d</span>`)).join('') : '<tr><td colspan="4" class="vazio"><i class="bi bi-exclamation-triangle mobile-icone" aria-hidden="true"></i>Nenhuma parcela em atraso.</td></tr>';
  renderCaixa();
}

/* ---------- fluxo de caixa ---------- */
const camposCaixa=['principal','juros','encargos','naoClassificado'];
const tituloCaixa=['Principal','Juros','Encargos','Sem classificação'];
$('caixaMes').value=hojeISO().slice(0,7);
$('caixaMes').addEventListener('change',renderCaixa);

function apurarCaixa(){
  const hoje=hojeISO(), mes=$('caixaMes').value || hoje.slice(0,7);
  const ultimo=new Date(mes+'-01T00:00');
  ultimo.setMonth(ultimo.getMonth()+1,0);
  const fim=dataISO(ultimo), corte=hoje<fim?hoje:fim;
  const linhas=[], totais=[0,0,0,0,0];
  let previsto=0, vencido=0;
  for(const e of db.emprestimos){
    for(const p of e.parcelas){
      const saldo=posicao(p,corte);
      if(e.data<=fim && saldo.vencimento.startsWith(mes)) previsto+=centavos(p.valor)-saldo.baixado;
      if((!dataValida(e.data)||e.data<=corte) && saldo.vencimento<corte) vencido+=saldo.total;
      for(const pg of p.pagamentos){
        const entrou=pg.data.startsWith(mes), saiu=pg.estornadoEm?.startsWith(mes);
        if(!entrou && !saiu) continue;
        const rateio=distribuicaoPagamento(p,pg);
        const partes=[...camposCaixa.map(campo=>rateio[campo]??0),centavos(pg.valor)];
        if(entrou) linhas.push({data:pg.data,id:pg.id,nome:cliente(e.clienteId).nome,contrato:e.id,tipo:'Pagamento',partes});
        if(saiu) linhas.push({data:pg.estornadoEm,id:pg.id,nome:cliente(e.clienteId).nome,contrato:e.id,tipo:'Estorno',partes:partes.map(v=>-v)});
        partes.forEach((v,i)=>{ totais[i]+=(entrou?v:0)-(saiu?v:0); });
      }
    }
  }
  linhas.sort((a,b)=>a.data.localeCompare(b.data)||a.id-b.id);
  return {mes,corte,previsto,vencido,linhas,totais};
}

function renderCaixa(){
  const {corte,previsto,vencido,linhas,totais}=apurarCaixa();
  const resumo=[['Previsto no mês',previsto],['Recebido líquido',totais[4]],['Saldo vencido da carteira',vencido]];
  $('caixaResumo').innerHTML=resumo.map(([nome,valor])=>`<div><small>${nome}</small><b>${brl(valor/100)}</b></div>`).join('');
  $('caixaCorte').textContent=`Posição em ${fd(corte)}. O previsto usa as parcelas programadas com vencimento no mês, deduzidas as baixas sem recebimento.`;
  $('caixaMovimentos').innerHTML=linhas.length ? linhas.map(linha=>`<tr><td>${fd(linha.data)}</td><td>${esc(linha.nome)}</td>
    <td>#${linha.contrato}</td><td>${linha.tipo}</td>${linha.partes.map(v=>`<td>${brl(v/100)}</td>`).join('')}</tr>`).join('')+
    `<tr><th scope="row" colspan="4">Total líquido</th>${totais.map(v=>`<td><b>${brl(v/100)}</b></td>`).join('')}</tr>`
    : '<tr><td colspan="9" class="vazio">Nenhum pagamento ou estorno neste mês.</td></tr>';
}

function baixarArquivo(nome,conteudo,tipo){
  const url=URL.createObjectURL(new Blob([conteudo],{type:tipo}));
  const a=document.createElement('a');
  a.href=url;
  a.download=nome;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

$('caixaExportar').addEventListener('click',()=>{
  const {mes,corte,previsto,vencido,linhas,totais}=apurarCaixa();
  const numero=v=>(v/100).toFixed(2).replace('.',',');
  const csv=valor=>`"${String(valor).replace(/"/g,'""')}"`;
  const nomeSeguro=nome=>/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(nome)?"'"+nome:nome;
  const linhasCsv=[
    ['Mês',mes,'Posição',fd(corte)],
    ['Previsto no mês',numero(previsto),'Saldo vencido da carteira',numero(vencido)],
    [],
    ['Data','Cliente','Contrato','Movimentação',...tituloCaixa,'Total'],
    ...linhas.map(l=>[fd(l.data),nomeSeguro(l.nome),l.contrato,l.tipo,...l.partes.map(numero)]),
    ['','','','Total líquido',...totais.map(numero)]
  ];
  baixarArquivo(`juristatech-caixa-${mes}.csv`,'\uFEFF'+linhasCsv.map(l=>l.map(csv).join(';')).join('\r\n'),'text/csv;charset=utf-8');
});

/* ---------- extratos e recibos ---------- */
$('imprimirDocumento').addEventListener('click',()=>window.print());

function abrirExtrato(clienteId, contratoId, indiceParcela){
  const c=cliente(clienteId), hoje=hojeISO();
  const contratos=db.emprestimos.filter(e=>e.clienteId===clienteId && (!contratoId || e.id===contratoId));
  const parcelas=contratos.flatMap(e=>e.parcelas.map((p,i)=>({e,p,i,saldo:posicao(p,hoje)}))
    .filter(({i})=>indiceParcela==null || i===indiceParcela));
  const saldo=parcelas.reduce((s,x)=>s+x.saldo.total,0);
  const recebido=parcelas.reduce((s,x)=>s+x.saldo.recebido,0);
  const linhas=parcelas.map(({e,p,saldo})=>`<tr><td>#${e.id}</td><td>${p.num}/${e.n}</td><td>${fd(p.venc)}</td><td>${brl(p.valor)}</td><td>${brl(saldo.recebido/100)}</td><td>${brl(saldo.total/100)}</td><td>${tagParcela(p,saldo,hoje,e)}</td></tr>`).join('');
  const movimentos=parcelas.flatMap(({e,p,i})=>{
    const eventos=p.pagamentos.flatMap(pg=>{
      const pagamento={data:pg.data,hora:pg.hora,id:pg.id,texto:'Pagamento',valor:pg.valor,recibo:!pg.estornadoEm ? pg.id : null};
      return pg.estornadoEm ? [pagamento,{data:pg.estornadoEm,hora:pg.estornadoEmHora,id:pg.id,texto:'Estorno',valor:-pg.valor}] : [pagamento];
    });
    eventos.push(...p.reagendamentos.map(r=>({data:r.data,hora:r.hora,id:r.id,texto:`Reagendamento · ${fd(r.anterior)} → ${fd(r.novo)}${r.motivo?` · ${r.motivo}`:''}`})));
    const ajustes={desconto:'Desconto',transferencia:'Saldo transferido para acordo',cancelamento:'Baixa por cancelamento'};
    eventos.push(...(p.ajustes??[]).map(a=>({data:a.data,hora:a.hora,id:a.id,texto:`${ajustes[a.motivo]} · ${a.nota}`,valor:a.valor})));
    return eventos.map(mov=>({...mov,e,p,i}));
  });
  if(indiceParcela==null){
    for(const e of contratos){
      if(dataValida(e.data)) movimentos.push({e,data:e.data,hora:e.hora,id:e.id,texto:e.origemId?`Acordo do contrato #${e.origemId}`:'Contrato registrado'});
      const encerramento=e.encerramento;
      if(encerramento){
        const texto={cancelamento:'Contrato cancelado',quitacao:'Quitação do contrato',parcelamento:`Renegociação · Acordo #${encerramento.novoId}`}[encerramento.tipo];
        movimentos.push({e,data:encerramento.data,hora:encerramento.hora,id:e.id,texto:`${texto} · ${encerramento.motivo}`});
      }
      for(const item of e.historico??[]){
        movimentos.push({...item,e,texto:item.tipo==='arquivamento'?'Contrato arquivado':'Contrato desarquivado'});
      }
    }
  }
  movimentos.sort((a,b)=>a.data.localeCompare(b.data) || (a.hora??'').localeCompare(b.hora??'') || a.id-b.id);
  const historico=movimentos.map(({data,hora,e,p,i,texto,valor,recibo})=>`<tr>
    <td>${esc(dataHora(data,hora))}</td><td>#${e.id}${p?` · ${p.num}/${e.n}`:''}</td><td>${esc(texto)}</td>
    <td>${valor==null?'—':brl(valor)} ${recibo?`<button class="btn-link acao-documento" onclick="abrirRecibo(${e.id},${i},${recibo})">Recibo</button>`:''}</td></tr>`).join('');
  $('conteudoDocumento').innerHTML=`<h2 id="docTitulo">Extrato ${indiceParcela==null?'do cliente':'da parcela'}</h2>
    <p><b>${esc(c.nome)}</b>${c.cpf?` · CPF ${formatarCPF(c.cpf)}`:''} · Emissão em ${fd(hoje)}</p>
    <p>Recebido líquido: <b>${brl(recebido/100)}</b> · Saldo atualizado: <b>${brl(saldo/100)}</b></p>
    ${contratos.map(e=>`<p>Contrato #${e.id} · ${fd(e.data)} · ${e.origemId?`Acordo referente ao contrato #${e.origemId} · Principal de ${brl(e.valor)}`:`Capital de ${brl(e.valor)} · ${e.taxa}% a.m.`}</p>`).join('')}
    <h3>Parcelas</h3><div class="wrap"><table><thead><tr><th>Contrato</th><th>Parcela</th><th>Vencimento</th><th>Valor</th><th>Recebido</th><th>Saldo</th><th>Situação</th></tr></thead>
    <tbody>${linhas||'<tr><td colspan="7">Nenhuma parcela registrada.</td></tr>'}</tbody></table></div>
    <h3>Movimentações</h3><div class="wrap"><table><thead><tr><th>Data</th><th>Contrato · parcela</th><th>Movimentação</th><th>Valor</th></tr></thead>
    <tbody>${historico||'<tr><td colspan="4">Nenhuma movimentação registrada.</td></tr>'}</tbody></table></div>`;
  abrir('mDocumento');
}

function abrirRecibo(contratoId, indice, pagamentoId){
  const e=db.emprestimos.find(x=>x.id===contratoId), p=e?.parcelas[indice];
  const pg=p?.pagamentos.find(x=>x.id===pagamentoId && !x.estornadoEm);
  if(!pg) return toast('Pagamento indisponível para recibo');
  const c=cliente(e.clienteId);
  $('conteudoDocumento').innerHTML=`<h2 id="docTitulo">Recibo de pagamento nº ${pg.id}</h2>
    <p>JuristaTech · Registro de recebimento</p>
    <dl class="dados-recibo">
      <dt>Cliente</dt><dd>${esc(c.nome)}${c.cpf?` · CPF ${formatarCPF(c.cpf)}`:''}</dd>
      <dt>Contrato</dt><dd>#${e.id} · Parcela ${p.num}/${e.n}</dd>
      <dt>Data do pagamento</dt><dd>${fd(pg.data)}</dd>
      <dt>Valor recebido</dt><dd><b>${brl(pg.valor)}</b></dd>
    </dl>`;
  abrir('mDocumento');
}

/* ---------- tarefas ---------- */
let tarefaEmEdicao=null;

function prepararFormTarefa(tarefa){
  tarefaEmEdicao=tarefa?.id ?? null;
  $('tituloFormTarefa').textContent=tarefa?'Editar tarefa':'Nova tarefa';
  $('tarefaTitulo').value=tarefa?.titulo ?? '';
  $('tarefaNotas').value=tarefa?.notas ?? '';
  $('tarefaPrazo').value=tarefa?.prazo ?? '';
  preencherVinculosTarefa(tarefa?.clienteId ?? '',tarefa?.contratoId ?? '');
  $('salvarTarefa').textContent=tarefa?'Salvar alterações':'Adicionar tarefa';
  $('cancelarTarefa').hidden=!tarefa;
}

function preencherVinculosTarefa(clienteId=$('tarefaCliente').value, contratoId=$('tarefaContrato').value){
  const seletor=$('tarefaCliente'), contratos=$('tarefaContrato');
  seletor.innerHTML='<option value="">Sem cliente</option>'+db.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome))
    .map(c=>`<option value="${c.id}">${esc(c.nome)}</option>`).join('');
  seletor.value=db.clientes.some(c=>c.id===Number(clienteId)) ? clienteId : '';
  const opcoes=db.emprestimos.filter(e=>e.clienteId===Number(seletor.value));
  contratos.innerHTML='<option value="">Sem contrato</option>'+opcoes.map(e=>`<option value="${e.id}">#${e.id} · ${fd(e.data)}</option>`).join('');
  contratos.value=opcoes.some(e=>e.id===Number(contratoId)) ? contratoId : '';
  contratos.disabled=!opcoes.length;
}
$('tarefaCliente').addEventListener('change',()=>preencherVinculosTarefa($('tarefaCliente').value,''));

function renderTarefas(){
  preencherVinculosTarefa();
  const hoje=hojeISO();
  const tarefas=db.tarefas.slice().sort((a,b)=>Number(a.concluida)-Number(b.concluida));
  $('tarefasVazias').hidden=tarefas.length>0;
  $('listaTarefas').innerHTML=tarefas.map(tarefa=>`<li class="item-tarefa" data-id="${esc(tarefa.id)}">
    <label><input type="checkbox"${tarefa.concluida?' checked':''}><span>${esc(tarefa.titulo)}</span></label>
    ${tarefa.prazo||tarefa.clienteId?`<p class="notas-tarefa">${tarefa.prazo?`<span class="tag ${!tarefa.concluida && tarefa.prazo<hoje?'atraso':'aberto'}">Prazo ${fd(tarefa.prazo)}</span> `:''}${tarefa.clienteId?esc(cliente(tarefa.clienteId).nome):''}</p>`:''}
    ${tarefa.notas?`<p class="notas-tarefa">${esc(tarefa.notas)}</p>`:''}
    <div class="acoes-tarefa">
      ${tarefa.contratoId?`<button type="button" class="btn-link" onclick="detalhe(${tarefa.contratoId})">Abrir contrato #${tarefa.contratoId}</button>`:''}
      <button type="button" class="btn-link" data-acao="editar">Editar</button>
      <button type="button" class="btn-link del" data-acao="excluir">Excluir</button>
    </div>
  </li>`).join('');
}

$('formTarefa').addEventListener('submit',evento=>{
  evento.preventDefault();
  const titulo=$('tarefaTitulo').value.trim(), notas=$('tarefaNotas').value.trim();
  if(!titulo){ $('tarefaTitulo').focus(); return toast('Informe o título da tarefa'); }
  const prazo=$('tarefaPrazo').value, clienteId=Number($('tarefaCliente').value)||null, contratoId=Number($('tarefaContrato').value)||null;
  if(prazo && !dataValida(prazo)) return toast('Informe um prazo válido');
  const dados={titulo,notas,prazo,clienteId,contratoId};
  const tarefa=db.tarefas.find(item=>item.id===tarefaEmEdicao);
  if(tarefa) Object.assign(tarefa,dados);
  else db.tarefas.push({id:db.seq++,...dados,concluida:false});
  prepararFormTarefa();
  salvar();
  $('tarefaTitulo').focus();
  toast(tarefa?'Tarefa atualizada':'Tarefa adicionada');
});
$('cancelarTarefa').addEventListener('click',()=>{
  prepararFormTarefa();
  $('tarefaTitulo').focus();
});
$('listaTarefas').addEventListener('change',evento=>{
  const campo=evento.target.closest('input[type="checkbox"]');
  if(!campo) return;
  const id=Number(campo.closest('li').dataset.id);
  const tarefa=db.tarefas.find(item=>item.id===id);
  if(!tarefa) return;
  tarefa.concluida=campo.checked;
  salvar();
  $('listaTarefas').querySelector(`[data-id="${id}"] input`)?.focus();
});
$('listaTarefas').addEventListener('click',evento=>{
  const acao=evento.target.closest('[data-acao]');
  if(!acao) return;
  const id=Number(acao.closest('li').dataset.id);
  const tarefa=db.tarefas.find(item=>item.id===id);
  if(!tarefa) return;
  if(acao.dataset.acao==='editar'){
    prepararFormTarefa(tarefa);
    $('tarefaTitulo').focus();
    return;
  }
  if(!confirm('Excluir esta tarefa?')) return;
  if(tarefaEmEdicao===id) prepararFormTarefa();
  db.tarefas=db.tarefas.filter(item=>item.id!==id);
  salvar();
  $('tarefaTitulo').focus();
  toast('Tarefa excluída');
});

/* ---------- backup ---------- */
$('btnExport').onclick=()=>{
  baixarArquivo(`juristatech-backup-${hojeISO()}.json`,JSON.stringify(db,null,2),'application/json');
  toast('Backup exportado');
};
$('impExportar').onclick=()=>$('btnExport').click();
$('btnImport').onclick=()=>$('fileImport').click();
$('fileImport').onchange=ev=>{
  const f=ev.target.files[0]; if(!f) return; const r=new FileReader();
  r.onload=()=>{
    try{
      const d=normalizarDados(JSON.parse(r.result));
      const contar=(dados,campo)=>dados.emprestimos.reduce((total,e)=>total+e.parcelas.reduce((s,p)=>s+(p[campo]?.length??0),0),0);
      const totais=dados=>[dados.clientes.length,dados.emprestimos.length,contar(dados,'pagamentos'),contar(dados,'ajustes'),contar(dados,'contatos'),dados.tarefas.length];
      const atual=totais(db), backup=totais(d);
      $('impArquivo').textContent=f.name;
      $('impResumo').innerHTML=['Clientes','Contratos','Pagamentos e registros estornados','Ajustes financeiros','Contatos de cobrança','Tarefas'].map((nome,i)=>
        `<tr><th scope="row">${nome}</th><td>${atual[i]}</td><td>${backup[i]}</td></tr>`).join('');
      $('impConfirmar').onclick=()=>{
        db=d;
        prepararFormTarefa();
        fechar('mImportacao');
        salvar();
        toast('Backup importado');
      };
      abrir('mImportacao');
      $('impExportar').focus();
    }catch{ toast('Arquivo inválido'); }
  };
  r.onerror=()=>toast('Não foi possível ler o backup.');
  r.readAsText(f); ev.target.value='';
};

/* ---------- init ---------- */
$('buscaCli').oninput=renderClientes; $('buscaEmp').oninput=renderEmprestimos; $('filtroEmp').onchange=renderEmprestimos;
function renderTudo(){ renderPainel(); renderClientes(); renderEmprestimos(); renderCobrancas(); renderRecebimentos(); renderTarefas(); }
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  document.querySelectorAll('.modal-bg.on').forEach(m=>fechar(m.id));
  if(atalhosMobile.open){
    atalhosMobile.open=false;
    atalhosMobile.querySelector('summary').focus();
  }
});
renderTudo();
