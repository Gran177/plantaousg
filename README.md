# PlantãoUSG — Agenda de Plantões e Exames de USG

Aplicativo web instalável (**PWA**) feito para controle diário de **agendas de ultrassonografia (USG)** e **plantões médicos**, com cálculo automático de valor fixo + produção por exame (**R$ 40,00 padrão**, configurável), controle de pagamentos e exportação de resumo para WhatsApp e Excel.

## Funcionalidades principais

- **Calendário interativo mensal**: visualize rapidamente os dias com agenda/plantão, cores por clínica/hospital, valor total diário e status de pagamento.
- **Lançamento rápido**:
  - Escolha **Agenda USG**, **Plantão** ou **Extra/Sobreaviso**.
  - Informe local, data, horário de início e fim (com suporte automático a **plantões noturnos** que viram a meia-noite, ex: `19:00–07:00 = 12h`), valor fixo e quantidade de exames realizados.
  - Valor por exame fixado em **R$ 40,00** por padrão (editável globalmente ou em um serviço específico).
  - Cálculo em tempo real do **total do serviço** e do **valor por hora (R$/h)**.
  - **Contador rápido (`−` / `+`)** direto no card do dia para somar exames durante a agenda sem abrir o formulário.
  - Opção de **repetir agenda semanalmente** no mês ou por 4 semanas.
- **Locais / Modelos salvos**: cadastre suas clínicas e hospitais favoritos com horário, cor, fixo e valor por exame para preencher novos lançamentos em 1 toque.
- **Resumo financeiro e controle de recebimentos**:
  - Faturamento do mês, últimos 6 meses ou ano (separando **Fixo** vs **Exames**).
  - Controle de status (**Agendado** → **A receber** → **Pago**) com ação de quitar um local inteiro de uma vez.
  - Ranking de rendimento por local (**R$/hora**, total de horas, exames e saldo a receber).
  - **Resumo pronto para copiar/compartilhar no WhatsApp / Nota Fiscal** (geral ou filtrado por clínica).
  - **Exportação CSV** compatível com Excel/Google Planilhas.
  - Meta mensal opcional e estimativa de valor líquido com percentual de imposto.
- **100% Offline + Backup JSON**: os dados ficam salvos localmente no celular e funcionam mesmo sem internet (ex: dentro de salas de USG ou hospitais). Exporte/importe backup em `.json` quando quiser.

---

## Como colocar como atalho (App) no Android

Para instalar o **PlantãoUSG** na tela inicial do Android como um aplicativo nativo (sem barra de navegador e funcionando offline), basta hospedar esta pasta gratuitamente em HTTPS:

### Opção 1 — Netlify Drop (mais rápida, 1 minuto, sem precisar de código)
1. Acesse [app.netlify.com/drop](https://app.netlify.com/drop) no computador.
2. Arraste a pasta `appplantoes` inteira para a área indicada.
3. O Netlify gera um link `https://...netlify.app` na hora.
4. Abra esse link no **Google Chrome** do seu celular Android.
5. Toque no botão **Instalar** no topo do app (ou no menu **⋮** → **Instalar aplicativo** / **Adicionar à tela inicial**).

### Opção 2 — GitHub Pages (grátis e permanente)
1. Crie um repositório no GitHub e envie os arquivos desta pasta.
2. Em **Settings → Pages**, selecione a branch `main` e pasta `/ (root)`.
3. Acesse `https://seu-usuario.github.io/seu-repositorio/` no Chrome do Android e toque em **Instalar**.

---

## Como testar localmente no computador

No terminal dentro da pasta `appplantoes`:

```powershell
python -m http.server 8080
```

Depois abra `http://localhost:8080` no navegador.
