function agendarSync(){
  sincronizacao?.agendar();
}

const sincronizacao=modoSync ? iniciarSincronizacao() : null;

function iniciarSincronizacao(){
  const dialogo=$('loginSync');
  const rascunhoKey='juristatech_sync_rascunho';
  let revisao=null, pendente=false, enviando=false, consultando=false, conflito=false;
  $('barraSync').hidden=false;
  dialogo.addEventListener('cancel',evento=>evento.preventDefault());

  function mensagem(texto){
    $('estadoSync').textContent=texto;
    $('exportarSync').hidden=!pendente;
    $('recarregarSync').hidden=!conflito;
  }
  const erroConflito='Outro dispositivo atualizou estes dados. Baixe suas alterações antes de carregar a versão do servidor.';

  function guardarRascunho(){
    try{
      if(pendente) sessionStorage.setItem(rascunhoKey,JSON.stringify({revisao,dados:db}));
      else sessionStorage.removeItem(rascunhoKey);
    }catch{
      return false;
    }
    return true;
  }

  function lerRascunho(){
    try{
      const item=JSON.parse(sessionStorage.getItem(rascunhoKey));
      if(item && Number.isSafeInteger(item.revisao)) return {...item,dados:normalizarDados(item.dados)};
    }catch{}
    return null;
  }

  function pedirLogin(erro=''){
    $('erroSync').textContent=erro;
    if(!dialogo.open) dialogo.showModal();
  }

  function aplicarEstado(pacote){
    db=normalizarDados(pacote.dados);
    revisao=pacote.revisao;
    pendente=false;
    conflito=false;
    guardarRascunho();
    prepararFormTarefa();
    renderTudo();
    mensagem('Sincronizado · backup automático no servidor');
  }

  function editando(){
    return Boolean(document.querySelector('.modal-bg.on') || tarefaEmEdicao!==null ||
      $('tarefaTitulo').value || $('tarefaNotas').value);
  }

  async function enviar(){
    if(enviando || !pendente || conflito || revisao===null || dialogo.open) return;
    enviando=true;
    let confirmado=false;
    const enviado=JSON.stringify(db);
    mensagem('Salvando no servidor…');
    try{
      const resposta=await fetch('/api/dados',{
        method:'PUT',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({revisao,dados:JSON.parse(enviado)})
      });
      if(resposta.status===401){ pedirLogin('Sua sessão expirou. Entre para enviar as alterações.'); return; }
      if(resposta.status===409){
        conflito=true;
        mensagem(erroConflito);
        return;
      }
      if(!resposta.ok){
        const erro=await resposta.json();
        mensagem(`Alterações pendentes. ${erro.erro || 'O servidor não confirmou o salvamento.'}`);
        return;
      }
      revisao=(await resposta.json()).revisao;
      pendente=JSON.stringify(db)!==enviado;
      guardarRascunho();
      confirmado=true;
      if(!pendente) mensagem('Sincronizado · backup automático no servidor');
    }catch{
      mensagem('Sem conexão · alterações pendentes');
    }finally{
      enviando=false;
      if(confirmado && pendente) void enviar();
    }
  }

  async function buscar({inicial=false, descartar=false}={}){
    if(consultando || enviando) return;
    if(!inicial && !descartar){
      if(dialogo.open || conflito) return;
      if(pendente){ void enviar(); return; }
      if(editando()) return;
    }
    consultando=true;
    const revisaoBuscada=revisao;
    const descartando=descartar ? JSON.stringify(db) : null;
    try{
      const sufixo=!inicial && !descartar && revisao!==null ? `?revisao=${revisao}` : '';
      const resposta=await fetch('/api/dados'+sufixo);
      if(!inicial && !descartar && revisaoBuscada!==revisao) return;
      if(resposta.status===401){ pedirLogin(); return; }
      if(resposta.status===204){
        if(!pendente) mensagem('Sincronizado · backup automático no servidor');
        return;
      }
      if(!resposta.ok) throw Error('Falha na consulta');
      const pacote=await resposta.json();
      if(!descartar && (enviando || (pendente && !inicial))) return;
      if(!inicial && !descartar && (revisaoBuscada!==revisao || editando())) return;
      if(descartar && descartando!==JSON.stringify(db)) return;
      const rascunho=inicial ? lerRascunho() : null;
      if(rascunho && JSON.stringify(rascunho.dados)!==JSON.stringify(pacote.dados)){
        db=rascunho.dados;
        revisao=rascunho.revisao;
        pendente=true;
        conflito=pacote.revisao!==revisao;
        renderTudo();
        mensagem(conflito?erroConflito:'Alterações pendentes');
      }else aplicarEstado(pacote);
      if(dialogo.open) dialogo.close();
      if(pendente && !conflito) void enviar();
    }catch{
      if(inicial) pedirLogin('Servidor indisponível. Tente novamente quando a conexão voltar.');
      mensagem('Sem conexão com o servidor');
    }finally{ consultando=false; }
  }

  $('formLoginSync').addEventListener('submit',async evento=>{
    evento.preventDefault();
    const botao=evento.submitter;
    botao.disabled=true;
    const usuario=$('usuarioSync').value, senha=$('senhaSync').value;
    $('senhaSync').value='';
    try{
      const resposta=await fetch('/api/login',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario,senha})
      });
      if(!resposta.ok){ pedirLogin((await resposta.json()).erro); return; }
      await buscar({inicial:true});
    }catch{ pedirLogin('Servidor indisponível'); }
    finally{ botao.disabled=false; }
  });

  $('exportarSync').addEventListener('click',()=>$('btnExport').click());
  $('recarregarSync').addEventListener('click',()=>{
    if(confirm('Substituir as alterações pendentes pela versão do servidor?')) void buscar({descartar:true});
  });
  $('sairSync').addEventListener('click',async ()=>{
    if(pendente || enviando) return toast('Sincronize ou exporte e carregue a versão do servidor antes de sair.');
    $('sairSync').disabled=true;
    try{
      const r=await fetch('/api/logout',{method:'POST'});
      if(!r.ok && r.status!==401) throw Error('Falha ao sair');
      aplicarEstado({dados:dadosVazios(),revisao:null});
      mensagem('Sessão encerrada');
      pedirLogin();
    }catch{ toast('Não foi possível encerrar a sessão'); }
    finally{ $('sairSync').disabled=false; }
  });

  setInterval(()=>{ if(!document.hidden) void buscar(); },7000);
  window.addEventListener('focus',()=>void buscar());
  window.addEventListener('online',()=>void buscar({inicial:dialogo.open}));
  mensagem('Conectando ao servidor…');
  void buscar({inicial:true});

  return {agendar(){
    pendente=true;
    const salvo=guardarRascunho();
    if(conflito) mensagem(erroConflito);
    else void enviar();
    if(!salvo) toast('O navegador não conseguiu guardar o rascunho. Exporte os dados antes de fechar a aba.');
  }};
}
