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
const r2 = v => Math.round(v*100)/100;
const TAXA_MAX = 1, MULTA = 0.02, MORA_MES = 0.01;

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
let db = JSON.parse(store.getItem('juristatech_db') || '{"clientes":[],"emprestimos":[],"seq":1}');
function salvar(){ store.setItem('juristatech_db', JSON.stringify(db)); renderTudo(); }
const cliente = id => db.clientes.find(c=>c.id===id) || {nome:'(removido)'};

function encargos(p){
  const hoje=hojeISO(); const d=dias(p.venc,hoje);
  if(p.pago || d<=0) return 0;
  return r2(p.valor*MULTA + p.valor*MORA_MES*(d/30));
}
function situacaoEmp(e){
  if(e.parcelas.every(p=>p.pago)) return 'quitado';
  if(e.parcelas.some(p=>!p.pago && p.venc<hojeISO())) return 'atraso';
  return 'aberto';
}
const saldoEmp = e => e.parcelas.filter(p=>!p.pago).reduce((s,p)=>s+p.valor,0);
const tagSit = s => ({quitado:'<span class="tag pago">Quitado</span>',atraso:'<span class="tag atraso">Em atraso</span>',aberto:'<span class="tag aberto">Em dia</span>'}[s]);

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
  if(id) Object.assign(db.clientes.find(c=>c.id===id),dados);
  else {
    id=db.seq++;
    db.clientes.push({id,criado:hojeISO(),...dados});
  }
  if(cadastroNoEmprestimo) preencherClientesEmp(id);
  fechar('mCliente'); salvar(); toast('Cliente salvo');
}
function excluirCliente(id){
  if(db.emprestimos.some(e=>e.clienteId===id)) return toast('Cliente possui empréstimos — exclua-os primeiro');
  if(!confirm('Excluir este cliente?')) return;
  db.clientes=db.clientes.filter(c=>c.id!==id); salvar(); toast('Cliente excluído');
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
      <td style="white-space:nowrap"><button class="btn-link" onclick="abrirEmprestimo(${c.id})"><i class="bi bi-plus-lg" aria-hidden="true"></i> Empréstimo</button> · <button class="btn-link" onclick="abrirCliente(${c.id})">Editar</button> · <button class="btn-link del" onclick="excluirCliente(${c.id})">Excluir</button></td></tr>`;
  }).join('') : '<tr><td colspan="7" class="vazio">Nenhum cliente cadastrado.</td></tr>';
}

/* ---------- empréstimos ---------- */
function calcEmp(){
  const valor=+$('eValor').value||0, n=+$('eN').value;
  let taxa=+$('eTaxa').value||0; if(taxa>TAXA_MAX){ taxa=TAXA_MAX; $('eTaxa').value=TAXA_MAX; } if(taxa<0) taxa=0;
  if(!Number.isInteger(n) || n<1 || n>120) return {valor,n,taxa,parc:0,quantidadeValida:false};
  const i=taxa/100; const parc = i===0 ? valor/n : valor*i/(1-Math.pow(1+i,-n));
  return {valor,n,taxa,parc:r2(parc),quantidadeValida:true};
}
function montarParcelas(c, inicio){
  if(!inicio || !c.quantidadeValida) return [];
  const parcelas=[]; let acum=0;
  for(let k=0;k<c.n;k++){
    const valor=k===c.n-1 ? r2(c.parc*c.n-acum) : c.parc;
    acum=r2(acum+valor);
    parcelas.push({num:k+1,venc:addMeses(inicio,k),valor,pago:false});
  }
  return parcelas;
}
let parcelasPrevistas=[], mesPrevisao='', diaPrevisao='';
function atualizarSim(){
  const c=calcEmp();
  const inicio=$('eVenc').value;
  if(inicio!==parcelasPrevistas[0]?.venc){ mesPrevisao=inicio.slice(0,7); diaPrevisao=inicio; }
  parcelasPrevistas=montarParcelas(c,inicio);
  $('sParc').textContent=c.quantidadeValida?brl(c.parc):'—';
  $('sTot').textContent=c.quantidadeValida?brl(c.parc*c.n):'—';
  $('sJur').textContent=c.quantidadeValida?brl(c.parc*c.n-c.valor):'—';
  $('sFim').textContent=fd(parcelasPrevistas.at(-1)?.venc);
  renderPrevisao();
}
['eValor','eTaxa','eN','eVenc'].forEach(id=>$(id).addEventListener('input',atualizarSim));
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
  mesPrevisao=$('eVenc').value.slice(0,7); diaPrevisao=$('eVenc').value;
  atualizarSim(); abrir('mEmprestimo');
}
function salvarEmprestimo(){
  const clienteId=+$('eCli').value;
  if(!db.clientes.some(c=>c.id===clienteId)){
    $('eNovoCliente').focus();
    return toast('Cadastre um cliente para registrar o empréstimo');
  }
  const c=calcEmp(); if(c.valor<=0) return toast('Informe o valor');
  if(!c.quantidadeValida) return toast('Informe de 1 a 120 parcelas inteiras');
  const data=$('eData').value, vencimento=$('eVenc').value;
  if(!data){ $('eData').focus(); return toast('Informe a data do empréstimo'); }
  if(!vencimento){ $('eVenc').focus(); return toast('Informe o 1º vencimento'); }
  const parcelas=montarParcelas(c,vencimento);
  db.emprestimos.push({id:db.seq++,clienteId,valor:c.valor,taxa:c.taxa,n:c.n,data,obs:$('eObs').value.trim(),parcelas});
  fechar('mEmprestimo'); salvar(); toast('Empréstimo registrado');
}
function renderEmprestimos(){
  const q=$('buscaEmp').value.toLowerCase(), f=$('filtroEmp').value;
  const lista=db.emprestimos.filter(e=>cliente(e.clienteId).nome.toLowerCase().includes(q) && (!f||situacaoEmp(e)===f)).sort((a,b)=>b.id-a.id);
  $('lEmprestimos').innerHTML = lista.length ? lista.map(e=>{
    const pagas=e.parcelas.filter(p=>p.pago).length;
    return `<tr><td>#${e.id}</td><td><b>${esc(cliente(e.clienteId).nome)}</b><br><span class="muted">${fd(e.data)}</span></td><td>${brl(e.valor)}</td><td>${e.taxa}% a.m.</td>
      <td>${pagas}/${e.n} × ${brl(e.parcelas[0].valor)}</td><td><div class="progresso"><i style="width:${pagas/e.n*100}%"></i></div></td>
      <td><b>${brl(saldoEmp(e))}</b></td><td>${tagSit(situacaoEmp(e))}</td><td><button class="btn btn-azul btn-sm" onclick="detalhe(${e.id})">Abrir</button></td></tr>`;
  }).join('') : '<tr><td colspan="9" class="vazio">Nenhum empréstimo encontrado.</td></tr>';
}
let detAtual=null;
function detalhe(id){
  const e=db.emprestimos.find(x=>x.id===id); if(!e) return; detAtual=id;
  const recebido=e.parcelas.reduce((s,p)=>s+(p.valorPago||0),0);
  $('dTitulo').textContent=`Contrato #${e.id} — ${cliente(e.clienteId).nome}`;
  $('dSub').textContent=`Emprestado em ${fd(e.data)} · ${brl(e.valor)} a ${e.taxa}% a.m. em ${e.n}x${e.obs?' · '+e.obs:''}`;
  $('dResumo').innerHTML=`<div><small>Valor emprestado</small><b>${brl(e.valor)}</b></div><div><small>Total do contrato</small><b>${brl(e.parcelas.reduce((s,p)=>s+p.valor,0))}</b></div><div><small>Recebido</small><b>${brl(recebido)}</b></div><div><small>Saldo</small><b>${brl(saldoEmp(e))}</b></div>`;
  const hoje=hojeISO();
  $('dParcelas').innerHTML=e.parcelas.map((p,i)=>{
    const st = p.pago?'<span class="tag pago">Pago</span>': p.venc<hoje?`<span class="tag atraso">Atraso ${dias(p.venc,hoje)}d</span>`: p.venc===hoje?'<span class="tag hoje">Vence hoje</span>':'<span class="tag aberto">A vencer</span>';
    return `<tr><td>${p.num}/${e.n}</td><td>${fd(p.venc)}</td><td>${brl(p.valor)}</td><td>${st}</td><td>${fd(p.dataPag)}</td><td>${p.pago?brl(p.valorPago):'—'}</td>
      <td>${p.pago?`<button class="btn-link del" onclick="estornar(${e.id},${i})">Estornar</button>`:`<button class="btn btn-verde btn-sm" onclick="pagar(${e.id},${i})">Receber</button>`}</td></tr>`;
  }).join('');
  $('dExcluir').onclick=()=>{ if(!confirm('Excluir este contrato e todo o histórico?')) return; db.emprestimos=db.emprestimos.filter(x=>x.id!==id); fechar('mDetalhe'); salvar(); toast('Contrato excluído'); };
  abrir('mDetalhe');
}
function pagar(eid,i){
  const e=db.emprestimos.find(x=>x.id===eid), p=e.parcelas[i];
  const enc=encargos(p);
  $('pgInfo').textContent=`${cliente(e.clienteId).nome} · Parcela ${p.num}/${e.n} · vencimento ${fd(p.venc)}${enc?` · encargos de atraso ${brl(enc)}`:''}`;
  $('pgData').value=hojeISO(); $('pgValor').value=r2(p.valor+enc).toFixed(2);
  $('pgOk').onclick=()=>{
    p.pago=true; p.dataPag=$('pgData').value||hojeISO(); p.valorPago=r2(+$('pgValor').value||p.valor);
    fechar('mPagar'); salvar(); if($('mDetalhe').classList.contains('on')) detalhe(eid); toast('Pagamento registrado');
  };
  abrir('mPagar');
}
function estornar(eid,i){
  if(!confirm('Estornar este pagamento?')) return;
  const p=db.emprestimos.find(x=>x.id===eid).parcelas[i]; p.pago=false; delete p.dataPag; delete p.valorPago;
  salvar(); if($('mDetalhe').classList.contains('on')) detalhe(eid); toast('Pagamento estornado');
}

/* ---------- cobranças ---------- */
function pendentes(){
  const out=[]; db.emprestimos.forEach(e=>e.parcelas.forEach((p,i)=>{ if(!p.pago) out.push({e,p,i}); })); return out;
}
function renderCobrancas(){
  const hoje=hojeISO();
  const lista=pendentes().filter(x=>x.p.venc<=hoje).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  $('lCobrancas').innerHTML = lista.length ? lista.map(({e,p,i})=>{
    const c=cliente(e.clienteId), d=dias(p.venc,hoje), enc=encargos(p);
    const tel=telefoneNacional(c.tel);
    const msg=encodeURIComponent(`Olá, ${c.nome}! Lembrete: a parcela ${p.num}/${e.n} no valor de ${brl(p.valor+enc)} venceu em ${fd(p.venc)}. Qualquer dúvida, estou à disposição.`);
    return `<tr><td><b>${esc(c.nome)}</b><br><span class="muted">${formatarTelefone(c.tel)||'sem telefone'}</span></td><td>#${e.id}</td><td>${p.num}/${e.n}</td><td>${fd(p.venc)}</td>
      <td>${d===0?'<span class="tag hoje">Hoje</span>':`<span class="tag atraso">${d} dias</span>`}</td><td>${brl(p.valor)}</td><td>${brl(enc)}</td><td><b>${brl(p.valor+enc)}</b></td>
      <td style="white-space:nowrap">${/^\d{10,11}$/.test(tel)?`<a class="btn-link" target="_blank" href="https://wa.me/55${tel}?text=${msg}">Lembrete</a> · `:''}<button class="btn btn-verde btn-sm" onclick="pagar(${e.id},${i})">Receber</button></td></tr>`;
  }).join('') : '<tr><td colspan="9" class="vazio"><i class="bi bi-check-circle" aria-hidden="true"></i> Nenhuma parcela vencida.</td></tr>';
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
    const venc=itens.filter(evento=>evento.p.venc===data).length;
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
  const primeira=parcelasPrevistas[0], ultima=parcelasPrevistas.at(-1);
  $('calendarioEmp').hidden=!primeira;
  if(!primeira){
    controlePrevisao.forEach(botao=>botao.disabled=true);
    $('mesAgendaEmp').textContent='';
    $('diaAgendaEmp').textContent='Informe o primeiro vencimento e o número de parcelas.';
    return;
  }
  const primeiroMes=primeira.venc.slice(0,7), ultimoMes=ultima.venc.slice(0,7);
  if(mesPrevisao<primeiroMes || mesPrevisao>ultimoMes) mesPrevisao=primeiroMes;
  const eventos=parcelasPrevistas.filter(p=>p.venc.startsWith(mesPrevisao)).map(p=>({data:p.venc,tipo:'vencimento',p}));
  if(!diaPrevisao.startsWith(mesPrevisao)) diaPrevisao=eventos[0]?.data || mesPrevisao+'-01';
  $('mesAgendaEmp').textContent=nomeMes(mesPrevisao);
  controlePrevisao[0].disabled=mesPrevisao===primeiroMes;
  controlePrevisao[1].disabled=mesPrevisao===ultimoMes;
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

/* ---------- recebimentos ---------- */
let diaAgendaRec='';
const mesRecebimentos = () => $('filtroMes').value || hojeISO().slice(0,7);
const contratosRecebimentos = () => db.emprestimos.filter(e=>!$('filtroClienteRec').value || String(e.clienteId)===$('filtroClienteRec').value);

function renderAgendaRec(contratos){
  const mes=mesRecebimentos(), hoje=hojeISO(), eventos=[];
  for(const e of contratos){
    for(const p of e.parcelas){
      const dataPag=p.pago && p.dataPag;
      if(dataPag && dataPag.startsWith(mes)) eventos.push({data:dataPag,tipo:'pagamento',e,p});
      if(p.venc.startsWith(mes) && p.venc!==dataPag) eventos.push({data:p.venc,tipo:'vencimento',e,p});
    }
  }
  if(!diaAgendaRec.startsWith(mes)){
    diaAgendaRec=hoje.startsWith(mes) ? hoje : (eventos.map(evento=>evento.data).sort()[0] || mes+'-01');
  }
  $('mesAgendaRec').textContent=nomeMes(mes);
  $('diaAgendaRec').textContent=fd(diaAgendaRec);
  const itens=desenharCalendario($('calendarioRec'),mes,diaAgendaRec,eventos);
  $('lAgendaRec').innerHTML=itens.length ? itens.map(({tipo,e,p})=>{
    const pagamento=tipo==='pagamento';
    const status=pagamento?'Pagamento registrado':p.pago?'Vencimento · Quitada':p.venc<hoje?'Vencimento · Em atraso':'Vencimento · Em aberto';
    const tag=pagamento||p.pago?'pago':p.venc<hoje?'atraso':'aberto';
    return `<tr><td>${esc(cliente(e.clienteId).nome)}</td><td>#${esc(e.id)}</td><td>${esc(p.num)}/${esc(e.n)}</td><td><span class="tag ${tag}">${status}</span></td><td>${fd(p.venc)}</td><td>${p.pago?fd(p.dataPag):'—'}</td><td><b>${brl(pagamento?p.valorPago:p.valor)}</b></td></tr>`;
  }).join('') : '<tr><td colspan="7" class="vazio">Sem vencimentos ou pagamentos neste dia.</td></tr>';
}

function renderHistoricoRec(contratos){
  const mes=$('filtroMes').value; const lista=[];
  contratos.forEach(e=>e.parcelas.forEach((p,i)=>{ if(p.pago && p.dataPag && (!mes||p.dataPag.startsWith(mes))) lista.push({e,p,i}); }));
  lista.sort((a,b)=>b.p.dataPag.localeCompare(a.p.dataPag));
  $('lRecebimentos').innerHTML = lista.length ? lista.map(({e,p,i})=>`<tr><td>${fd(p.dataPag)}</td><td><b>${esc(cliente(e.clienteId).nome)}</b></td><td>#${e.id}</td><td>${p.num}/${e.n}</td><td><b style="color:var(--verde-esc)">${brl(p.valorPago)}</b></td><td><button class="btn-link del" onclick="estornar(${e.id},${i})">Estornar</button></td></tr>`).join('')
    : '<tr><td colspan="6" class="vazio">Nenhum recebimento no período.</td></tr>';
  $('totRec').textContent=brl(lista.reduce((s,x)=>s+x.p.valorPago,0));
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
  let capital=0, recebido=0, receber=0, atraso=0, nAtraso=0;
  db.emprestimos.forEach(e=>{ capital+=e.valor; e.parcelas.forEach(p=>{ if(p.pago) recebido+=p.valorPago||0; else { receber+=p.valor; if(p.venc<hoje){ atraso+=p.valor; nAtraso++; } } }); });
  $('kCapital').textContent=brl(capital); $('kRecebido').textContent=brl(recebido); $('kReceber').textContent=brl(receber); $('kAtraso').textContent=brl(atraso);
  $('bAtraso').hidden=!nAtraso; $('bAtraso').textContent=nAtraso;
  $('pontoAlertaMobile').hidden=!nAtraso;
  $('alertasMobile').setAttribute('aria-label',nAtraso ? `Ver cobranças (${nAtraso} em atraso)` : 'Ver cobranças');
  const pend=pendentes();
  const prox=pend.filter(x=>x.p.venc>=hoje && x.p.venc<=em7s).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  const atr=pend.filter(x=>x.p.venc<hoje).sort((a,b)=>a.p.venc.localeCompare(b.p.venc));
  const linha=(x,col)=>`<tr style="cursor:pointer" onclick="detalhe(${x.e.id})"><td><b>${esc(cliente(x.e.clienteId).nome)}</b></td><td>${x.p.num}/${x.e.n}</td><td>${col}</td><td>${brl(x.p.valor)}</td></tr>`;
  $('pProximos').innerHTML = prox.length ? prox.map(x=>linha(x, x.p.venc===hoje?'<span class="tag hoje">Hoje</span>':fd(x.p.venc))).join('') : '<tr><td colspan="4" class="vazio"><i class="bi bi-calendar4 mobile-icone" aria-hidden="true"></i>Nada vence nos próximos 7 dias.</td></tr>';
  $('pAtrasos').innerHTML = atr.length ? atr.map(x=>linha(x,`<span class="tag atraso">${dias(x.p.venc,hoje)}d</span>`)).join('') : '<tr><td colspan="4" class="vazio"><i class="bi bi-exclamation-triangle mobile-icone" aria-hidden="true"></i>Nenhuma parcela em atraso.</td></tr>';
}

/* ---------- backup ---------- */
$('btnExport').onclick=()=>{
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));
  a.download=`juristatech-backup-${hojeISO()}.json`; a.click(); toast('Backup exportado');
};
$('btnImport').onclick=()=>$('fileImport').click();
$('fileImport').onchange=ev=>{
  const f=ev.target.files[0]; if(!f) return; const r=new FileReader();
  r.onload=()=>{ try{ const d=JSON.parse(r.result); if(!d.clientes||!d.emprestimos) throw 0; if(!confirm('Substituir todos os dados atuais pelo backup?')) return; db=d; salvar(); toast('Backup importado'); }catch{ toast('Arquivo inválido'); } };
  r.readAsText(f); ev.target.value='';
};

/* ---------- init ---------- */
$('buscaCli').oninput=renderClientes; $('buscaEmp').oninput=renderEmprestimos; $('filtroEmp').onchange=renderEmprestimos;
function renderTudo(){ renderPainel(); renderClientes(); renderEmprestimos(); renderCobrancas(); renderRecebimentos(); }
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  document.querySelectorAll('.modal-bg.on').forEach(m=>fechar(m.id));
  if(atalhosMobile.open){
    atalhosMobile.open=false;
    atalhosMobile.querySelector('summary').focus();
  }
});
renderTudo();
