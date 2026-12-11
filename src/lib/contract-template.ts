/**
 * Texto original do modelo "Desenvolvimento de site" (contrato assinado com a
 * For Wheels / vzan.com.br, maio de 2026), com as correções combinadas:
 * - Cláusula 6ª: "3 parcelas iguais" contradizia a divisão 30/40/30 — agora
 *   a forma de pagamento e as etapas são campos, com os valores calculados;
 * - "Parágrafo segundo. o." (typo), CONTRATADO → CONTRATADA, "Cláusula 15"
 *   sem o "ª" e o parágrafo único da Cláusula 14ª que repetia o caput.
 *
 * Marcação (a mesma do editor do modelo no sistema):
 *   # Título            linha centralizada em destaque
 *   ## Seção            título de seção centralizado
 *   > texto             linha alinhada à direita
 *   **negrito**
 *   {{campo}}           valor do contrato; {{campo|n}} → "15 (quinze)",
 *                       {{campo|nf}} → "2 (duas)", {{campo|pct}} → "2% (dois por cento)"
 *   [[assinaturas]]     bloco de assinaturas das duas partes
 * Parágrafos são separados por uma linha em branco.
 */
export const MODELO_SITE = `# CONTRATO DE PRESTAÇÃO DE SERVIÇOS
# DESENVOLVIMENTO DE SITE

**CONTRATADA: KREATIV.AE – CREATIVE DIGITAL AGENCY LTDA**, pessoa jurídica de direito privado, estabelecida na Rua Fernando de Noronha, 1100, TR2 - 705, na cidade de Londrina (PR), inscrita no CNPJ/MF sob nº 55.733.012/0001-17.

**CONTRATANTE: {{contratante_nome}}**, {{contratante_qualificacao}}.

## DO OBJETO DO CONTRATO

**Cláusula 1ª.** O presente contrato tem como objeto o desenvolvimento de um website institucional para a **CONTRATANTE** referente ao endereço de internet, domínio **{{dominio}}**, em conformidade com os padrões e normas vigentes.

**Parágrafo primeiro.** O website institucional terá um layout personalizado, utilizando a logomarca, diretrizes visuais, cores e demais materiais institucionais previamente fornecidos pela **CONTRATANTE**.

**Parágrafo segundo.** Todo conteúdo do website será fornecido previamente pela **CONTRATANTE** e, após a entrega do website, este será gerenciado pela **CONTRATANTE** através de um painel de controle utilizando a plataforma {{plataforma}}, podendo assim gerenciar notícias, páginas, produtos, imagens e as principais configurações pertinentes ao website.

**Parágrafo terceiro.** O escopo da prestação dos serviços compreenderá:
I – desenvolvimento do front-end, incluindo layout, identidade visual e interface previamente aprovados pela **CONTRATANTE**;
II – desenvolvimento do back-end, incluindo painel administrativo e funcionalidades necessárias para edição e gestão autônoma do website pela **CONTRATANTE**;
III – implementação das funcionalidades previstas no escopo contratado;
IV – disponibilização dos acessos administrativos necessários à gestão do website.

**Parágrafo quarto.** Não estão incluídos no escopo originalmente contratado serviços de produção de conteúdo, redação publicitária, fotografia, filmagem, criação de imagens em alta resolução, aquisição de imagens em bancos de dados, conversão de arquivos, digitação de textos ou quaisquer outras demandas não expressamente previstas neste contrato. Eventuais serviços adicionais solicitados pela **CONTRATANTE** dependerão de aprovação prévia de orçamento específico.

## DO DESENVOLVIMENTO

**Cláusula 2ª.** Após a assinatura do contrato e o recebimento dos materiais necessários ao desenvolvimento inicial do projeto, a **CONTRATADA** terá o prazo de até {{prazo_layout|n}} dias corridos para criação e apresentação do layout inicial do website.

**Parágrafo primeiro.** A apresentação do layout será realizada por meio eletrônico, mediante envio de prévia/esboço do website para análise e aprovação da **CONTRATANTE**.

**Parágrafo segundo.** A **CONTRATANTE** terá o prazo de até {{prazo_aprovacao|n}} dias corridos para aprovação, solicitação de ajustes ou reprovação do layout apresentado, mediante manifestação por e-mail, WhatsApp ou outro meio eletrônico válido.

**Parágrafo terceiro.** A **CONTRATANTE** poderá solicitar ajustes de elementos visuais, bem como alteração integral do layout, limitada a até {{reformulacoes|nf}} reformulações completas.

**Parágrafo quarto.** Caso a **CONTRATANTE** solicite alteração integral do layout aprovado anteriormente, os prazos de desenvolvimento poderão ser revistos proporcionalmente, mediante alinhamento entre as partes.

**Cláusula 3ª.** A **CONTRATADA** apresentará à **CONTRATANTE** referências visuais, propostas de layout, estrutura estética ou protótipos iniciais do website para análise e definição da linha visual a ser adotada no projeto.

**Parágrafo primeiro.** A **CONTRATANTE** compromete-se a fornecer, no prazo de até {{prazo_materiais|n}} dias corridos contados da solicitação e apresentação de referências pela **CONTRATADA**, todos os conteúdos, materiais e informações necessários ao desenvolvimento do website, incluindo textos, imagens, vídeos, logotipos, referências visuais e demais elementos pertinentes ao projeto.

**Parágrafo segundo.** Após a apresentação das referências pela **CONTRATADA**, a **CONTRATANTE** deverá indicar o layout, estilo visual ou direção estética escolhida, podendo solicitar ajustes ou alterações dentro dos limites previstos neste contrato.

**Parágrafo terceiro.** Após a aprovação do layout pela **CONTRATANTE**, a **CONTRATADA** terá o prazo de até {{prazo_desenvolvimento|n}} dias corridos para conclusão do desenvolvimento do website e entrega do projeto finalizado.

**Parágrafo quarto.** A aprovação do layout pela **CONTRATANTE** não implica aceite definitivo do website, permanecendo a **CONTRATADA** responsável pela entrega integral das funcionalidades, estabilidade, operacionalidade e conformidade técnica do projeto.

**Parágrafo quinto.** A **CONTRATADA** deverá utilizar plugins, bibliotecas, temas e componentes regularmente licenciados e compatíveis com boas práticas de desenvolvimento seguro.

**Parágrafo sexto.** Concluído o desenvolvimento, o website será disponibilizado para homologação técnica pela **CONTRATANTE**.

**Parágrafo sétimo.** A **CONTRATANTE** terá o prazo de até {{prazo_homologacao|n}} dias úteis para realização de testes e validação operacional do website. Durante o período de homologação, a **CONTRATANTE** poderá apontar falhas, bugs, inconsistências ou desconformidades técnicas, devendo a **CONTRATADA** realizar as correções necessárias sem custo adicional.

**Parágrafo oitavo.** O aceite final do website ocorrerá somente após aprovação expressa da **CONTRATANTE**.

**Cláusula 4ª.** Pequenas alterações que não estejam diretamente relacionadas à estrutura do website, tais como ajustes de cores, fontes, textos, imagens ou movimentação de elementos, poderão ser solicitadas pela **CONTRATANTE** durante o processo de desenvolvimento, desde que compatíveis com o escopo originalmente contratado.

**Parágrafo primeiro.** Após o aceite final do website, a **CONTRATANTE** contará com período de suporte técnico e garantia de {{garantia|n}} dias corridos, destinado à correção de falhas, bugs, incompatibilidades ou problemas técnicos relacionados aos serviços desenvolvidos pela **CONTRATADA**.

**Parágrafo segundo.** O suporte previsto nesta cláusula não abrange desenvolvimento de novas funcionalidades, alterações estruturais ou modificações fora do escopo originalmente contratado.

**Parágrafo terceiro.** Expirado o período de suporte e garantia, eventuais serviços adicionais poderão ser contratados mediante aprovação prévia de orçamento pela **CONTRATANTE**.

**Cláusula 5ª.** Nos casos em que o website possuir funcionalidades de loja virtual, catálogo de produtos ou e-commerce, a **CONTRATADA** realizará o cadastramento inicial de até {{produtos|n}} produtos.

**Parágrafo primeiro.** O cadastramento dos demais produtos será de responsabilidade da **CONTRATANTE**, devendo a **CONTRATADA** prestar suporte operacional durante o período de suporte previsto na Cláusula 4ª, sem custo adicional, desde que não configure atividade extraordinária ou fora do escopo originalmente contratado.

**Parágrafo segundo.** Caso o website não possua funcionalidades de e-commerce, loja virtual ou catálogo de produtos, esta cláusula será desconsiderada.

## DOS VALORES E FORMAS DE PAGAMENTO

**Cláusula 6ª.** O valor total para o desenvolvimento do escopo deste Contrato é de {{valor_total}}, a ser pago via {{forma_pagamento}}, conforme as etapas abaixo:
(I) {{pct_assinatura|pct}} do valor total, correspondente a {{parcela_assinatura}}, na assinatura do Contrato;
(II) {{pct_layout|pct}} do valor total, correspondente a {{parcela_layout}}, após aprovação formal do layout e estrutura inicial do website pela **CONTRATANTE**;
(III) {{pct_entrega|pct}} do valor total, correspondente a {{parcela_entrega}}, após conclusão integral dos serviços, entrega do website em ambiente definitivo e aceite técnico final pela **CONTRATANTE**.

**Parágrafo primeiro.** Em caso de atraso no pagamento de qualquer valor previsto neste contrato, poderá incidir multa moratória de {{multa_atraso|pct}} sobre o valor em atraso, acrescida de correção monetária e juros legais proporcionais ao período de inadimplemento.

**Parágrafo segundo.** A suspensão da execução dos serviços pela **CONTRATADA** somente poderá ocorrer após notificação prévia à **CONTRATANTE** e concessão de prazo razoável para regularização do débito.

**Parágrafo terceiro.** Nenhum valor adicional será devido pela **CONTRATANTE** sem prévia aprovação expressa de orçamento complementar.

**Cláusula 7ª.** O custo para manutenção do website, que inclui o registro e hospedagem do domínio da empresa, é de total responsabilidade da **CONTRATANTE**, devendo os respectivos valores, fornecedores e periodicidade de cobrança serem previamente informados pela **CONTRATADA** e aprovados pela **CONTRATANTE**.

**Parágrafo primeiro.** Em caso de inadimplemento dos serviços de hospedagem ou domínio perante os respectivos fornecedores, o website poderá ficar indisponível ou o domínio poderá ser suspenso, não sendo a **CONTRATADA** responsável por obrigações financeiras assumidas diretamente pela **CONTRATANTE** junto a terceiros.

**Parágrafo segundo.** A **CONTRATADA** realizará, sem custo adicional durante a vigência contratual, backup mensal do conteúdo do website e atualização dos plugins e componentes utilizados, observadas as limitações técnicas da plataforma {{plataforma}} e desde que não envolvam alterações estruturais ou desenvolvimento adicional.

**Parágrafo terceiro.** A realização de backups e atualizações pela **CONTRATADA** não afasta sua responsabilidade por falhas decorrentes de ação, omissão, negligência técnica ou utilização inadequada de plugins, temas ou componentes instalados pela própria **CONTRATADA**.

**Cláusula 8ª.** Caso a **CONTRATANTE** deseje fazer alterações de nível estrutural ou incluir recursos adicionais ao website futuramente, o valor deverá ser consultado previamente junto à **CONTRATADA**.

## CONFIDENCIALIDADE, PROTEÇÃO DE DADOS E PI

**Cláusula 9ª.** Após a quitação dos valores devidos, pertencerão à **CONTRATANTE** os direitos sobre os elementos customizados desenvolvidos especificamente para o projeto, sem prejuízo de bibliotecas, temas, plugins, fontes, imagens e componentes de terceiros, que deverão possuir licenças válidas e informadas à **CONTRATANTE**. A **CONTRATADA** declara que os materiais por ela fornecidos não violam direitos de terceiros e manterá a **CONTRATANTE** indene por reclamações decorrentes de violação causada por ato da **CONTRATADA**.

**Cláusula 10ª.** As Partes comprometem-se a cumprir a Lei n. 13.709/2018, tratando dados pessoais apenas na medida necessária à execução contratual. A **CONTRATADA** deverá adotar medidas técnicas e administrativas de segurança, tratar dados conforme instruções da **CONTRATANTE**, manter confidencialidade, comunicar incidentes de segurança imediatamente e cooperar com solicitações de titulares, autoridades e auditorias razoáveis.

**Cláusula 11ª.** A **CONTRATADA** deverá observar boas práticas de desenvolvimento seguro, controle de acessos, senhas fortes, segregação de perfis, atualização de plugins e temas, uso de componentes confiáveis, backups periódicos e registro de intervenções. É vedada a manutenção de acessos administrativos desnecessários após o aceite final, salvo autorização expressa da **CONTRATANTE**.

**Cláusula 12ª.** Todas as informações técnicas, comerciais, estratégicas, credenciais, conteúdos não publicados, dados de clientes, fornecedores e demais informações acessadas em razão deste contrato serão confidenciais e não poderão ser divulgadas ou utilizadas para finalidade diversa da execução contratual. As obrigações de confidencialidade e sigilo previstas nesta cláusula permanecerão vigentes por prazo indeterminado, inclusive após o término, rescisão ou encerramento do presente Contrato, enquanto as informações não se tornarem públicas de forma legítima e sem violação deste instrumento.

**Cláusula 13ª.** A **CONTRATADA** não poderá subcontratar total ou parcialmente os serviços sem autorização prévia e escrita da **CONTRATANTE**, permanecendo integralmente responsável pelos atos, omissões, qualidade, prazos, confidencialidade e segurança dos terceiros eventualmente autorizados.

**Cláusula 14ª.** No aceite final, rescisão ou solicitação da **CONTRATANTE**, a **CONTRATADA** deverá entregar acessos administrativos, arquivos, backups, credenciais, relação de plugins/temas/licenças, documentação mínima e demais elementos necessários à continuidade do website, sendo vedada a retenção de domínio, hospedagem, código, conteúdo, credenciais ou quaisquer ativos digitais como meio de pressão comercial.

## DA RESCISÃO

**Cláusula 15ª.** Qualquer das partes poderá rescindir o presente Contrato mediante comunicação escrita à outra parte.

**Parágrafo primeiro.** Em caso de rescisão pela **CONTRATANTE** após o início da execução dos serviços, a **CONTRATADA** fará jus apenas aos valores proporcionais às etapas efetivamente executadas até a data da rescisão, observados os pagamentos já realizados.

**Parágrafo segundo.** Eventuais valores pagos antecipadamente pela **CONTRATANTE** e não correspondentes às etapas efetivamente executadas deverão ser devolvidos proporcionalmente pela **CONTRATADA**, acrescidos de atualização monetária pelo IPCA.

**Parágrafo terceiro.** A retenção de valores pela **CONTRATADA** dependerá da comprovação objetiva dos serviços efetivamente executados até a data da rescisão, vedada retenção automática, multa fixa ou indenização desvinculada da efetiva execução contratual.

**Parágrafo quarto.** Em caso de rescisão ou impossibilidade de continuidade do projeto pela **CONTRATADA**, esta deverá entregar à **CONTRATANTE** todos os arquivos, acessos, conteúdos, materiais, backups e elementos produzidos até a data da rescisão, sem retenção de informações ou ativos digitais.

**Parágrafo quinto.** Qualquer eventual substituição da equipe responsável, cessão da execução contratual ou indicação de terceiros para continuidade do projeto dependerá de aprovação prévia e expressa da **CONTRATANTE**.

## DO FORO

Para dirimir questões resultantes deste instrumento, as partes elegem o foro de {{foro}}, com expressa renúncia de qualquer outro, por mais privilegiado que seja.

E por estarem justos e contratados, assinam o presente instrumento em 02 (duas) vias de igual teor e forma.

> **{{local_assinatura}}, {{data_assinatura}}.**

[[assinaturas]]
`;
