# Inscrições e preparação Pix Sicredi

Revisão: 21/10/2026. A inscrição calcula taxa fixa e kits. A emissão Pix administrativa está implementada e desativada por padrão; o Pix automático da inscrição e a conciliação ainda não foram conectados.

## Mapa para manutenção

- `src/components/form/registration/`: formulário público, configuração administrativa, consulta e impressão. O diretório real é `registration`, não `registracion`.
- `src/lib/registrations/model.ts`: tipos, campos permitidos, validação de respostas, kits e cálculo em centavos. Cópia sincronizada em `server-coqueiral/src/scripts/registration-model.ts`.
- `POST /api/inscricoes/autorizar`: origem, reCAPTCHA, revisão e abertura; persiste os dados validados e emite ticket HMAC de 30 minutos. Usa `registration-protocol.ts` para protocolo único.
- `/api/inscricoes/formularios`: criação/edição restrita a Admin/Dirigente, sessão assinada e controle de revisão.
- `POST /inscricoes` no Node: valida ticket e revisão, assume processamento por atualização condicional, valida anexos, grava Drive e conclui Mongo. Reenvio de ticket concluído retorna o protocolo existente.
- `/api/inscricoes/recebidas`, `/pdf` e notificações reutilizam os registros. `completed` significa envio recebido, não pagamento liquidado.
- Mongo: `registrationForms` e `registrations` no banco `site-coqueiral`. Drive guarda arquivos privados e snapshot JSON. Configuração e operações anteriores: `INSCRICOES.md`, `EMAILS.md`, `ENVIRONMENT.md` e `COLECOES-BANCO-DE-DADOS.md`.
- Node Express também mantém uploads genéricos, SAAE e Mathias em `src/http/server.ts`; não reutilizar esses uploads como autorização financeira.

## Contrato implementado

`registrationForms.pixExpirationHours`: inteiro entre 1 e 720, padrão 24 inclusive para formulários antigos. Limite de 720 é política local, não limite atribuído ao banco. O administrativo configura duração; o instante absoluto de vencimento só deve ser calculado na criação efetiva da cobrança.

`registrations.payment`: `status`, `confirmed`, `amountCents`, `expirationSeconds`; campos opcionais para futura integração: `txid`, `copyPaste`, `expiresAt`, `confirmedAt`, `endToEndId`. O backend inicializa os dados, sem aceitar estado financeiro enviado pelo navegador. Valores positivos começam `pending`, `confirmed: false`; gratuitos usam `not-required`, também sem alegar confirmação bancária. Snapshot do Drive inclui o mesmo objeto na conclusão. Não houve migração de registros anteriores nem alteração em banco real.

Estados previstos: `pending`, `creating`, `awaiting-payment`, `paid`, `expired`, `review-required`, `not-required`. Não há endpoint para avançá-los nesta etapa. Confirmação futura exige evidência bancária e registro de auditoria. Anexo e resposta do navegador nunca comprovam liquidação.

## Documentação oficial consultada

- [Portal: visão geral](https://developer.sicredi.com.br/api-portal/pt-br/content/api-pix-overview) e [documentação](https://developer.sicredi.com.br/api-portal/pt-br/content/api-pix-documentacao): não acessíveis pelo leitor nesta revisão.
- [Guia técnico oficial](https://www.sicredi.com.br/media/produtos/filer_public/2026/01/13/guia_tecnico_integracoes_apipix.pdf).
- [Segurança geral](https://developers.sicredi.com.br/public/docs/general-information).
- [Criar cobrança com txid](https://developers.sicredi.com.br/public/reference/put_cob-txid).

A integração Pix usa mTLS e OAuth2 Client Credentials. CSR é solicitação, não certificado de cliente emitido. Precisamos do certificado assinado e cadeia fornecidos pelo Sicredi, chave privada correspondente, Client ID/Secret, chave Pix da conta e ambiente habilitado. Não confundir autenticação da API de boletos com a API Pix.

Para prazo relativo de 24h, a proposta é cobrança imediata `cob` com `calendario.expiracao = 86400`, não cobrança `cobv` com data civil de vencimento. Usar `PUT /cob/{txid}` com identificador estável por inscrição. Consultar cobrança/Pix para conciliação e aproveitar token durante validade.

O guia contém inconsistências: tabela descreve `expires_in` em milissegundos, mas exemplo mostra 3599 e texto refere segundos; cita recursos v2 e exemplo v3. Validar versão e resposta em homologação; não fixar interpretação nem habilitar produção sem essa confirmação.

## Próxima implementação e controles necessários

1. Adaptador Sicredi exclusivamente no Node, com URLs do ambiente verificadas, mTLS, TLS validado, timeout e cache de token com renovação concorrente controlada. Certificados via segredo/volume privado; nunca `NEXT_PUBLIC_*`.
2. Gerar e persistir txid alfanumérico estável (26–35 caracteres) antes da chamada. Índice único esparso em `payment.txid`, trava condicional e trilha de tentativas. Não usar protocolo curto como txid.
3. Concluir upload e cadastro antes de emitir cobrança. Separar falha de cobrança da limpeza do Drive: após emissão, timeout ou falha Mongo não pode apagar inscrição nem criar outro txid. Consultar o txid existente antes de repetir; resultado incerto exige conciliação.
4. Expor copia e cola e vencimento somente ao titular do ticket. Renovar acesso à cobrança sem permitir alterar preço ou destinatário pelo navegador. Inscrição já concluída deve continuar recuperável mesmo se formulário fechar.
5. Webhook HTTPS como sinal para consultar banco; confirmar valor, txid e endToEndId, impedir replay, registrar evidência e alteração condicional. Implementar conciliação periódica para perda de notificação. Só então marcar `paid` e `confirmed: true`. Política para pagamentos parciais, tardios e devoluções ainda precisa ser implementada.
6. Testar timeout após aceitação pelo banco, concorrência, repetição, pagamento divergente, queda entre banco e Mongo e falha de webhook, usando mocks e homologação antes de produção.

Pontos existentes a tratar nessa integração: ticket de upload expira em 30 minutos (menor que validade Pix); registros `processing` interrompidos exigem revisão; reenvio de inscrição concluída atualmente verifica abertura do formulário antes de recuperá-la. Isso não deve bloquear conciliação ou recuperação de pagamento.

## Chaves e Git

### Configuração escolhida para Railway

Usar variáveis privadas do serviço Node com conteúdo dos arquivos em Base64, carregado diretamente em memória pelo cliente Pix do Node. Base64 preserva bytes e quebras de linha, mas não criptografa segredos.

```dotenv
SICREDI_PIX_ENABLED=false
SICREDI_PIX_ENV=homologacao
SICREDI_PIX_KEY=
SICREDI_PIX_CLIENT_ID=
SICREDI_PIX_CLIENT_SECRET=
SICREDI_PIX_CERT_BASE64=
SICREDI_PIX_PRIVATE_KEY_BASE64=
SICREDI_PIX_PRIVATE_KEY_PASSPHRASE=
SICREDI_PIX_CA_BASE64=
```

`CERT_BASE64`: certificado da aplicação assinado pelo Sicredi. `PRIVATE_KEY_BASE64`: uma única chave privada, preferencialmente a versão protegida por senha. `PRIVATE_KEY_PASSPHRASE`: sua senha. `CA_BASE64`: cadeia de certificados. O cliente aceita um certificado DER ou um conjunto PEM e monta o certificado TLS em memória. Não enviar CSR ao ambiente de execução.

Chave recebedora de produção informada pelo responsável: `05991537000184`. Em homologação, preencher `SICREDI_PIX_KEY` com a chave fornecida pelo Sicredi para esse ambiente. As URLs são escolhidas pelo cliente conforme o ambiente; as credenciais também devem corresponder a ele.

No Railway: serviço Node → Variables → New Variable. Inserir Base64 em uma linha, sem aspas; inserir a senha e credenciais como valores normais. Guardar cópia segura e aplicar Seal às variáveis sensíveis pelo menu de três pontos. Revisar e implantar as mudanças para entrarem em vigor. Não compartilhar essas variáveis com o frontend. Referência: https://docs.railway.com/variables.

As regras anteriores `.key*` não ignoravam nomes terminados em `.key`. Acrescentadas regras `*.key`, `*.csr`, `*.cer`, `*.crt`, `*.p12`, `*.pfx` em ambos os projetos. Os três arquivos informados no servidor não estavam rastreados e agora são ignorados, verificado por `git check-ignore -v`. O conteúdo das chaves não foi lido. Essa verificação do índice atual não equivale a auditoria de todo o histórico Git.


## Cobranças administrativas e taxa fixa

- Formulários aceitam `registrationFeeCents` de 0 a 10.000.000 centavos. O servidor soma a taxa aos kits escolhidos, ignora valores do navegador e salva o valor usado na autorização e no arquivo do Drive. Quando existe taxa positiva, kits são opcionais.
- Área restrita → Cobranças Pix. Admin/Dirigente gera Pix avulso, contribuição ou outra cobrança, com descrição, valor e validade. Mongo `adminCharges`: chave primária é o txid, com meio de pagamento, ambiente, autor e estado. A tela lista os 25 últimos. A emissão não confirma liquidação.
- No Node, configure explicitamente `SICREDI_PIX_ENV=homologacao` e, após verificar certificado/chave, as credenciais e a chave Pix do ambiente, `SICREDI_PIX_ENABLED=true`. Deixe desligado em produção até a homologação. Next usa `URL_UPLOAD` e ambos usam o mesmo `INSCRICOES_SECRET` e banco. O servidor usa hosts do Sicredi e não segue redirecionamentos.
- Manual Pix v2.1: OAuth2 client credentials com mTLS, expiração em segundos, host de homologação api-pix-h.sicredi.com.br e recurso de cobrança /api/v3/cob. Os tokens temporários são solicitados e renovados no Node; `SICREDI_TOKEN_HOMOLOGACAO` e `SICREDI_TOKEN_PRODUCAO` podem ficar vazias.
- Em caso de falha depois do registro, a consulta usa GET com o mesmo txid e não refaz o PUT. Se a cobrança não existir no banco após conferir, a equipe pode emitir uma nova. Não compartilhe Pix de homologação.
- Boletos são uma etapa separada: a API de Cobrança v3.9 tem autenticação distinta. As credenciais Pix não são usadas para boletos.
