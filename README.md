# JuristaTech — Sistema de Controle de Empréstimos

Aplicação web estática (HTML + CSS + JavaScript puro), com Bootstrap Icons incluído no projeto para uso offline.

## Estrutura

```
juristatech/
├── index.html      # Estrutura das telas e modais
├── css/style.css   # Estilos (paleta em :root — azul, verde, preto, branco)
├── js/app.js       # Lógica: clientes, empréstimos, cobranças, recebimentos, backup
├── vendor/bootstrap-icons/ # Fonte, estilos e licença dos ícones (v1.13.1)
└── .vscode/        # Extensões recomendadas
```

## Como rodar

- Abra `index.html` direto no navegador, **ou**
- No VS Code, instale a extensão recomendada **Live Server** e clique em "Go Live" (recarrega a página a cada alteração).

## Calendários

- Em **Recebimentos**, filtre por cliente e selecione um dia para consultar vencimentos e pagamentos registrados. Limpar o mês volta ao mês atual no calendário e mostra o histórico sem filtro de mês.
- Em **Novo empréstimo**, abra **Calendário das parcelas** para conferir os vencimentos e valores previstos antes de registrar o empréstimo.

## Dados

- Ficam salvos no `localStorage` do navegador, na chave `juristatech_db`.
- Use **Exportar backup** / **Importar backup** (menu lateral) para levar os dados para outro navegador ou computador.

Formato:

```json
{
  "seq": 3,
  "clientes":    [{ "id": 1, "nome": "", "cpf": "", "tel": "", "end": "", "obs": "", "criado": "AAAA-MM-DD" }],
  "emprestimos": [{ "id": 2, "clienteId": 1, "valor": 3000, "taxa": 1, "n": 6, "data": "AAAA-MM-DD", "obs": "",
                    "parcelas": [{ "num": 1, "venc": "AAAA-MM-DD", "valor": 517.65, "pago": true,
                                   "dataPag": "AAAA-MM-DD", "valorPago": 517.65 }] }]
}
```

## Regras de cálculo (js/app.js)

| Constante  | Valor | Uso |
|------------|-------|-----|
| `TAXA_MAX` | 1     | Juros máximos ao mês (%) — Lei de Usura (Decreto 22.626/33) |
| `MULTA`    | 0.02  | Multa por atraso (2%) |
| `MORA_MES` | 0.01  | Juros de mora ao mês (1%, pró-rata por dia) |

As parcelas são fixas, calculadas pela Tabela Price; a última parcela absorve o arredondamento.

## Ideias para próximos passos

- Login e banco de dados (ex.: Supabase, Firebase ou um backend Node/SQLite) para usar em vários dispositivos
- Geração de contrato/recibo em PDF
- Gráfico de recebimentos por mês
- Validação dos dígitos verificadores do CPF
