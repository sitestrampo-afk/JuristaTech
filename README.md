# JuristaTech — Sistema de Controle de Empréstimos

Aplicação de controle de empréstimos com modo local e servidor opcional para sincronização. O modo local roda no navegador e inclui os ícones para uso offline.

## Estrutura

```
juristatech/
├── index.html      # Estrutura das telas e modais
├── css/style.css   # Estilos (paleta em :root — verde, preto e neutros)
├── js/app.js       # Telas, pagamentos, extratos e tarefas
├── js/financeiro.js # Cálculos e compatibilidade com backups anteriores
├── js/sync.js      # Login, sincronização e resolução de conflitos
├── server.cjs      # Servidor Node.js com SQLite e backups automáticos
├── vendor/bootstrap-icons/ # Fonte, estilos e licença dos ícones (v1.13.1)
└── .vscode/        # Extensões recomendadas
```

## Como rodar

- Abra `index.html` direto no navegador, **ou**
- No VS Code, instale a extensão recomendada **Live Server** e clique em "Go Live" (recarrega a página a cada alteração).

## Sincronização e login

Use o Node.js 24 ou superior. Em PowerShell, na pasta do projeto:

```powershell
$juristaSegredo = Read-Host 'Senha do JuristaTech (mín. 12 caracteres)' -AsSecureString
$env:JURISTA_PASSWORD = [System.Net.NetworkCredential]::new('', $juristaSegredo).Password
node server.cjs
```

- Abra **http://127.0.0.1:8787** e entre com o usuário `jurista`. Use `JURISTA_USER` para definir outro nome. O servidor usa uma conta por instalação.
- Para acesso no celular e no computador, abra o mesmo endereço HTTPS nos dois dispositivos. Configure `JURISTA_HOST` com o IP do servidor ou `0.0.0.0`, `JURISTA_TLS_CERT` e `JURISTA_TLS_KEY` com os caminhos do certificado aceito pelos dispositivos e da chave privada. Também é possível manter o Node em loopback, publicar com um proxy HTTPS e informar a origem pública em `JURISTA_ORIGIN`. `JURISTA_PORT` altera a porta padrão.
- Para migrar do modo local, exporte um backup no navegador antigo e importe-o dentro do app autenticado. A importação substitui os dados existentes no ambiente aberto.
- A instalação cria o banco `juristatech.sqlite` e atualiza um backup JSON por dia em `backups/`, com retenção das últimas 30 cópias diárias. `JURISTA_DATA_DIR` define a pasta. No Windows, o padrão é `%LOCALAPPDATA%\JuristaTech`. Os backups podem ser restaurados pelo botão **Importar backup**.
- Se dois dispositivos salvarem sobre a mesma revisão, o segundo recebe um aviso. Baixe as alterações pendentes antes de carregar a versão atual do servidor. Um rascunho fica na sessão da aba enquanto houver alterações pendentes.

## Calendários

- Em **Recebimentos**, filtre por cliente e selecione um dia para consultar vencimentos e pagamentos registrados. Limpar o mês volta ao mês atual no calendário e mostra o histórico sem filtro de mês.
- Em **Novo empréstimo**, abra **Calendário das parcelas**, selecione o dia combinado com o cliente e clique em **Definir primeiro pagamento**. Os vencimentos seguintes são recalculados a partir da data escolhida.

## Tarefas

- Abra **Tarefas** no menu lateral ou no menu do topo do celular. Cada item pode ter anotações e ser marcado como concluído.
- Vincule um cliente e um contrato, se necessário, e informe o prazo. O contrato pode ser aberto pela lista de tarefas.
- A lista é salva com os demais dados e incluída no backup.

## Pagamentos, extratos e reagendamentos

- Em **Empréstimos → Abrir → Receber**, escolha a data e informe o valor recebido. Um pagamento parcial mantém a diferença em aberto. Para corrigir um lançamento anterior ao último pagamento ativo da parcela, estorne os lançamentos posteriores e registre a correção em ordem de data.
- Em **Recebimentos**, use **Recibo** ou **Estornar** em um pagamento. Em **Clientes**, abra **Extrato** para ver parcelas, saldo e histórico. A opção **Imprimir / salvar PDF** abre a impressão do navegador.
- Em **Empréstimos → Abrir → Reagendar**, escolha um novo vencimento para uma parcela em aberto. O histórico guarda a data anterior e o motivo, e o calendário passa a usar o novo vencimento.

## Cobranças, acordos e fluxo de caixa

- Em **Cobranças**, filtre por faixa de atraso, saldo e acompanhamento. Use **Contato** para anotar o que foi combinado e informar a promessa de pagamento ou o próximo retorno. A anotação fica vinculada à parcela. O link **WhatsApp** abre o lembrete para envio manual.
- Em **Empréstimos → Abrir → Registrar acordo**, escolha desconto, quitação ou reparcelamento. O desconto reduz primeiro o saldo das parcelas mais antigas. Na quitação, confira o valor efetivamente recebido hoje antes de confirmar. No reparcelamento, o saldo após desconto vira um contrato vinculado, sem acréscimo de novos juros. Ambos os contratos ficam disponíveis para consulta.
- **Cancelar contrato** baixa o saldo em aberto sem lançar recebimento e preserva o histórico. Contratos encerrados podem ser arquivados ou desarquivados. O estorno de pagamentos em contratos arquivados exige desarquivamento. Contratos encerrados por cancelamento, quitação em acordo ou reparcelamento têm o lançamento original protegido para manter as condições do encerramento.
- Em **Painel → Fluxo de caixa mensal**, acompanhe o previsto pelo cronograma, o recebido líquido de estornos e o saldo vencido da carteira na data de corte. A tabela e o CSV detalham principal, juros e encargos. Em backups antigos, a composição é estimada pelas parcelas e pelo histórico disponível. Valores que não puderem ser conciliados aparecem em **Sem classificação**.
- **Importar backup** exibe as quantidades de registros atuais e do arquivo antes da substituição. A mesma tela permite baixar uma cópia dos dados atuais.

## Dados

No modo local, os dados usam a chave `juristatech_db` no navegador. Use **Exportar backup** ou **Importar backup** para transferi-los. Backups antigos são aceitos e os pagamentos individuais são migrados para o histórico.

Exemplo de backup:

```json
{
  "seq": 5,
  "clientes":    [{ "id": 1, "nome": "", "cpf": "", "tel": "", "end": "", "obs": "", "criado": "AAAA-MM-DD" }],
  "emprestimos": [{ "id": 2, "clienteId": 1, "valor": 500, "taxa": 1, "n": 1, "data": "AAAA-MM-DD", "obs": "",
                    "parcelas": [{ "num": 1, "venc": "AAAA-MM-DD", "valor": 505,
                                   "pagamentos": [{ "id": 4, "data": "AAAA-MM-DD", "valor": 100 }],
                                   "reagendamentos": [] }] }],
  "tarefas":     [{ "id": 3, "titulo": "Revisar pendências", "notas": "", "concluida": false,
                    "clienteId": 1, "contratoId": 2, "prazo": "AAAA-MM-DD" }]
}
```

## Regras de cálculo

A Tabela Price usa a taxa mensal informada. A última parcela recebe o ajuste necessário para que a soma em centavos corresponda ao total contratado.

No cálculo configurado no app, a multa de 2% é aplicada uma vez por parcela e a mora mensal de 1% é proporcional aos dias e ao saldo da parcela. Para um pagamento, o cálculo usa a data informada e destina primeiro o valor aos encargos vencidos. Um reagendamento preserva os encargos acumulados até a alteração e atualiza o vencimento do saldo em aberto.
