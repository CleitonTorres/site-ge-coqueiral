# Upload compartilhado com o Aprender

## Consumidores e migração

Revisão em 26/11/2026: o único consumidor ativo de POST /uploadImagens no site principal é o cadastro de notícias, em src/app/administrativo/area-restrita/page.tsx. Usa bucket site-coqueiral-storage e pasta uploads-imagens-news, com arquivos file-0, file-1 etc. O retorno continua {message, urlsImagens}.

A rota /upload é distinta e foi preservada. Após busca nos consumidores do site principal, /uploadSaae, /updateSaae, /uploadFilesSAAE e /mathias foram removidas do servidor externo em 26/11/2026. O componente visual Mathias e as APIs de SAAE do Next.js são independentes e foram preservados. A verificação cobre o código do site principal, não consumidores externos nem logs de acesso.

O Bearer AUTORIZATION está presente em configurações públicas legadas e deixa de autorizar esta rota. Notícias agora solicitam um ticket de dois minutos a POST /api/uploads/autorizar, com sessão assinada, origem e perfil atual no banco verificados. O Node valida a assinatura com INSCRICOES_SECRET, fixa o destino e aceita somente JPG/PNG. Reentrar no administrativo pode ser necessário para obter o cookie de sessão.

Publicar site e Node de forma coordenada: clientes antigos que continuem usando AUTORIZATION receberão 401 após a atualização do servidor. Ambos precisam do mesmo INSCRICOES_SECRET privado, com pelo menos 32 caracteres. Demais rotas legadas continuam com sua autenticação anterior e não devem receber o token do Aprender.

## Configuração do Aprender

No servidor externo (Railway):

| Variável | Valor |
| --- | --- |
| APRENDER_UPLOAD_TOKEN | Segredo exclusivo e aleatório com pelo menos 32 caracteres |
| APRENDER_UPLOAD_BUCKET | Mesmo valor de BUCKET_NAME do Aprender |
| APRENDER_UPLOAD_FOLDER | Mesmo valor de DESTINATION_FOLDER do Aprender |

No backend do Aprender, manter BUCKET_NAME e DESTINATION_FOLDER e adicionar APRENDER_UPLOAD_TOKEN com o mesmo segredo configurado no Railway. Nunca colocar esse token em variáveis públicas, código enviado ao navegador ou logs. Não precisa compartilhar INSCRICOES_SECRET com o Aprender.

O backend do Aprender deve validar a sessão e permissão do usuário e encaminhar multipart/form-data para /uploadImagens com Authorization: Bearer seguido de APRENDER_UPLOAD_TOKEN. Mapear BUCKET_NAME para bucketName e DESTINATION_FOLDER para destinationFolder. Os campos podem ser omitidos: nesse caso o servidor usa os destinos configurados. Se informados, devem ser exatamente iguais; subpastas arbitrárias não são aceitas.

A pasta deve ser um prefixo sem barra inicial/final, com segmentos contendo letras, números, hífen ou sublinhado, separados por /. Bucket e pasta desconhecidos não são inventados automaticamente. O operador deve configurar os valores reais. O servidor usa a conta Google existente, que precisa ter permissão de criar/excluir objetos no destino.

## Limites e comportamento

- Até 10 arquivos, 10 MB cada e 30 MB por requisição.
- Aprender aceita PDF, JPG, PNG e WebP; MIME declarado deve corresponder à assinatura inicial do arquivo. Essa checagem não substitui antivírus nem garante conteúdo inofensivo.
- Extensão final vem do formato reconhecido; nome é UUID, não o nome fornecido pelo cliente. HTML, SVG, executáveis, Office, vídeo e ZIP não são aceitos nesta versão.
- Requisições autenticadas: até 30 por minuto e 3 uploads simultâneos por integração, por processo. Escalar réplicas requer limitador e controle de replay compartilhados. Tickets de notícias são de uso único por processo.
- Temporários são removidos em finally. Em falha, objetos já enviados são removidos na medida do possível; falhas de limpeza geram aviso operacional.
- Token errado: 401; destino/origem não autorizado: 403; arquivo incompatível: 415; limite de tamanho: 413; frequência/concorrência: 429. CORS permite o domínio HTTPS do Aprender, mas não substitui autenticação.
- Aprender usa cache private, no-store, e PDF com download como anexo. Notícias mantêm cache público. Esses metadados não alteram permissões IAM do bucket. URLs retornadas não são assinadas: documentos confidenciais exigem bucket privado e uma futura rota autenticada ou URL assinada para leitura.

Não definir Content-Type manualmente ao enviar FormData pelo fetch: o cliente define o boundary. Não é necessário configurar CORS do bucket para o upload servidor-servidor; leitura direta pelo browser pode exigir política própria conforme a operação.

## Verificação

TypeScript nos dois projetos; build do Node e node --test tests/storage-upload.test.cjs. Testes usam dados sintéticos, sem enviar arquivos ao Google Storage. Fazer teste de implantação com sessão real e um arquivo sintético permitido após configurar destinos e publicar ambos os serviços.
