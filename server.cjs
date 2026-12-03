const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { promisify } = require('node:util');
const { randomBytes, scrypt, scryptSync, timingSafeEqual } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { dadosVazios, normalizarDados } = require('./js/financeiro.js');

const usuario = process.env.JURISTA_USER || 'jurista';
const senha = process.env.JURISTA_PASSWORD;
if (!senha || senha.length < 12) {
  console.error('Defina JURISTA_PASSWORD com pelo menos 12 caracteres antes de iniciar.');
  process.exit(1);
}
const salt = randomBytes(32);
const senhaHash = scryptSync(senha, salt, 64);
delete process.env.JURISTA_PASSWORD;
const calcularHash = promisify(scrypt);
const host = process.env.JURISTA_HOST || '127.0.0.1';
const porta = Number(process.env.JURISTA_PORT || 8787);
const cert = process.env.JURISTA_TLS_CERT;
const key = process.env.JURISTA_TLS_KEY;
if (Boolean(cert) !== Boolean(key) || (!cert && !['127.0.0.1', '::1', 'localhost'].includes(host))) {
  console.error('Configure JURISTA_TLS_CERT e JURISTA_TLS_KEY para atender na rede.');
  process.exit(1);
}
const origemPublica = process.env.JURISTA_ORIGIN ? new URL(process.env.JURISTA_ORIGIN) : null;
if (origemPublica && origemPublica.protocol !== 'https:') throw Error('JURISTA_ORIGIN requer HTTPS');
const cookieSeguro = Boolean(cert || origemPublica);

const dir = path.resolve(process.env.JURISTA_DATA_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), 'JuristaTech'));
const backups = path.join(dir, 'backups');
fs.mkdirSync(backups, { recursive: true, mode: 0o700 });
const banco = new DatabaseSync(path.join(dir, 'juristatech.sqlite'), { timeout: 5000 });
banco.exec(`PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS estado (
    id INTEGER PRIMARY KEY CHECK (id=1), revisao INTEGER NOT NULL, dados TEXT NOT NULL
  ) STRICT`);
banco.prepare('INSERT OR IGNORE INTO estado VALUES (1, 0, ?)').run(JSON.stringify(dadosVazios()));
const consultar = banco.prepare('SELECT revisao, dados FROM estado WHERE id=1');
const atualizar = banco.prepare('UPDATE estado SET revisao=revisao+1, dados=? WHERE id=1 AND revisao=?');

function fazerBackup() {
  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const arquivo = path.join(backups, `backup-${hoje}.json`);
  const temporario = path.join(backups, `.${randomBytes(12).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(temporario, consultar.get().dados, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temporario, arquivo);
    const antigos = fs.readdirSync(backups).filter(nome => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(nome)).sort().reverse().slice(30);
    for (const nome of antigos) fs.unlinkSync(path.join(backups, nome));
  } catch (erro) {
    console.error('Falha ao atualizar o backup automático:', erro.message);
    try { fs.unlinkSync(temporario); } catch {}
  }
}
fazerBackup();
setInterval(fazerBackup, 60 * 60 * 1000).unref();

const arquivos = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/css/style.css', ['css/style.css', 'text/css; charset=utf-8']],
  ...['financeiro.js', 'app.js', 'sync.js'].map(nome => ['/js/' + nome, ['js/' + nome, 'text/javascript; charset=utf-8']]),
  ['/vendor/bootstrap-icons/bootstrap-icons.min.css', ['vendor/bootstrap-icons/bootstrap-icons.min.css', 'text/css; charset=utf-8']],
  ...['woff', 'woff2'].map(tipo => [
    '/vendor/bootstrap-icons/fonts/bootstrap-icons.' + tipo,
    ['vendor/bootstrap-icons/fonts/bootstrap-icons.' + tipo, 'font/' + tipo]
  ])
]);
const pagina = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('</head>', '<meta name="juristatech-sync" content="1">\n</head>');
const sessoes = new Map();
const tentativas = new Map();
const tempoSessao = 12 * 60 * 60;
const respostaJson = (res, status, dados) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(dados));
};
const tokenSessao = req => /(?:^|;\s*)jurista_sessao=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
function cookie(res, token, idade) {
  res.setHeader('Set-Cookie', `jurista_sessao=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${idade}${cookieSeguro ? '; Secure' : ''}`);
}
function limparSessoes() {
  const agora = Date.now();
  for (const [token, validade] of sessoes) if (validade <= agora) sessoes.delete(token);
  for (const [ip, tentativa] of tentativas) if (tentativa.ate <= agora) tentativas.delete(ip);
}
setInterval(limparSessoes, 60_000).unref();

async function receberJson(req, limite) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    req.resume();
    throw Object.assign(Error('Use JSON'), { status: 415 });
  }
  const blocos = [];
  let tamanho = 0;
  // Continua drenando o pedido acima do tamanho máximo para enviar uma resposta HTTP.
  for await (const bloco of req) {
    tamanho += bloco.length;
    if (tamanho <= limite) blocos.push(bloco);
  }
  if (tamanho > limite) throw Object.assign(Error('Arquivo acima do limite'), { status: 413 });
  try { return JSON.parse(Buffer.concat(blocos).toString('utf8')); }
  catch { throw Object.assign(Error('JSON inválido'), { status: 400 }); }
}

async function login(req, res) {
  limparSessoes();
  const ip = req.socket.remoteAddress;
  const tentativa = tentativas.get(ip) || { total: 0, ate: Date.now() + 15 * 60_000 };
  if (tentativa.total >= 10) return respostaJson(res, 429, { erro: 'Muitas tentativas. Aguarde alguns minutos.' });
  const credenciais = await receberJson(req, 4096);
  if (typeof credenciais?.senha !== 'string' || credenciais.senha.length > 1024) {
    return respostaJson(res, 400, { erro: 'Credenciais inválidas' });
  }
  const atual = tentativas.get(ip) || tentativa;
  if (atual.total >= 10) return respostaJson(res, 429, { erro: 'Muitas tentativas. Aguarde alguns minutos.' });
  atual.total++;
  tentativas.set(ip, atual);
  const calculado = await calcularHash(credenciais.senha, salt, 64);
  if (credenciais.usuario !== usuario || !timingSafeEqual(senhaHash, calculado)) {
    return respostaJson(res, 401, { erro: 'Usuário ou senha inválidos' });
  }
  tentativas.delete(ip);
  sessoes.delete(tokenSessao(req));
  const token = randomBytes(32).toString('base64url');
  sessoes.set(token, Date.now() + tempoSessao * 1000);
  cookie(res, token, tempoSessao);
  return respostaJson(res, 200, { ok: true });
}

async function atender(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/')) {
      const arquivo = arquivos.get(url.pathname);
      if (!arquivo || !['GET', 'HEAD'].includes(req.method)) return respostaJson(res, 404, { erro: 'Não encontrado' });
      res.writeHead(200, { 'Content-Type': arquivo[1] });
      return res.end(req.method === 'HEAD' ? undefined
        : arquivo[0] === 'index.html' ? pagina : fs.readFileSync(path.join(__dirname, arquivo[0])));
    }
    const origem = origemPublica?.origin || `${cert ? 'https' : 'http'}://${req.headers.host}`;
    if (req.method !== 'GET' && req.headers.origin !== origem) return respostaJson(res, 403, { erro: 'Origem inválida' });
    if (url.pathname === '/api/login' && req.method === 'POST') return await login(req, res);
    const token = tokenSessao(req);
    if (!(sessoes.get(token) > Date.now())) return respostaJson(res, 401, { erro: 'Entre na sua conta' });
    if (url.pathname === '/api/logout' && req.method === 'POST') {
      sessoes.delete(token);
      cookie(res, '', 0);
      return respostaJson(res, 200, { ok: true });
    }
    if (url.pathname === '/api/dados' && req.method === 'GET') {
      const estado = consultar.get();
      if (url.searchParams.get('revisao') === String(estado.revisao)) {
        res.writeHead(204).end();
        return;
      }
      return respostaJson(res, 200, { revisao: estado.revisao, dados: JSON.parse(estado.dados) });
    }
    if (url.pathname === '/api/dados' && req.method === 'PUT') {
      const pedido = await receberJson(req, 8 * 1024 * 1024);
      let dados;
      try { dados = JSON.stringify(normalizarDados(pedido?.dados)); }
      catch { return respostaJson(res, 400, { erro: 'Dados inválidos' }); }
      if (!Number.isSafeInteger(pedido.revisao)) return respostaJson(res, 400, { erro: 'Revisão inválida' });
      const atual = consultar.get();
      if (atual.dados === dados) return respostaJson(res, 200, { revisao: atual.revisao });
      if (!atualizar.run(dados, pedido.revisao).changes) return respostaJson(res, 409, { erro: 'Dados atualizados em outro dispositivo' });
      fazerBackup();
      return respostaJson(res, 200, { revisao: pedido.revisao + 1 });
    }
    return respostaJson(res, 404, { erro: 'Não encontrado' });
  } catch (erro) {
    if (!erro.status) console.error(erro);
    if (!res.headersSent) respostaJson(res, erro.status || 500, { erro: erro.status ? erro.message : 'Erro interno do servidor' });
    else res.end();
  }
}

const servidor = cert
  ? https.createServer({ cert: fs.readFileSync(cert), key: fs.readFileSync(key) }, atender)
  : http.createServer(atender);
servidor.requestTimeout = 30_000;
servidor.listen(porta, host, () => console.log(`JuristaTech em ${origemPublica?.origin || `${cert ? 'https' : 'http'}://${host}:${servidor.address().port}`}`));
