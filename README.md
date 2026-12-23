# VJ Finanças

Controle financeiro pessoal e do casal, em PHP e MySQL, com aplicativo instalável no celular.

- `sistema/`: o sistema que vai para a hospedagem
- `instalador.php`: arquivo único que baixa e instala o sistema
- `ferramentas/publicar.php`: prepara uma versão nova
- `index.html` e `icones/`: modelo inicial de abertura e login
- [`ETAPAS.md`](ETAPAS.md): o que está pronto e o que vem depois

## Instalar no InfinityFree

1. No painel, abra **MySQL Databases** e crie um banco. Anote servidor, nome do banco, usuário e senha.
2. Em **Free SSL Certificates**, ative o SSL do endereço. A digital e o aplicativo no celular só funcionam com `https://`.
3. No **File Manager**, envie o `instalador.php` para a pasta `htdocs`.
4. Abra `https://seu-endereco/instalador.php` e toque em **Instalar**.
5. Informe os dados do banco, crie sua conta e guarde o código de recuperação.

Instale logo depois de enviar o arquivo: a primeira pessoa que abrir a tela cria a conta principal.

## Atualizar

No sistema: **Ajustes, Atualização, Buscar atualização**. Antes de instalar, ele confere cada arquivo e guarda uma cópia dos arquivos e do banco. Se a versão nova falhar, a anterior volta sozinha. As cinco últimas cópias ficam em **Administração, Sistema, Versões anteriores**.

## Administração

Em **Mais, Administração** ou `https://seu-endereco/painel/`. Entrar no aplicativo não abre essa área: ela pede e-mail, senha e o código de 6 números do celular.

Para ativar, na primeira vez:

1. Abra a Administração. O sistema grava um código em `dados/codigo-do-painel.php`.
2. No **File Manager** da hospedagem, abra esse arquivo e copie os 12 números. Eles valem 2 horas.
3. Informe o código, seu e-mail e sua senha (10 ou mais caracteres, com letras e números; se precisar, toque em **Criar nova senha**), e leia o QR com o Google Authenticator ou outro autenticador.
4. Guarde os dez códigos reserva fora do celular.

Trocou de celular ou perdeu os códigos: toque em **Troquei de celular** e repita os mesmos passos.

O que protege essa área:

- Sessão própria, um aparelho por vez, encerrada após 15 minutos parada ou 4 horas no total
- Código do celular pedido de novo para trocar a chave Pix, baixar backup, apagar contas e outras ações delicadas
- Limite de tentativas, com a mesma resposta para qualquer erro
- Registro de tudo que foi feito, que acusa linha mudada ou apagada
- Segredos cifrados com uma chave que fica só em `dados/chave.php`, fora do banco e do GitHub
- Nenhuma tela ou rota mostra lançamentos, contas ou saldos dos usuários

Proteja também com verificação em duas etapas a conta do GitHub e a da hospedagem: quem entra nelas consegue trocar os arquivos do sistema.

## Publicar uma versão

```
php ferramentas/publicar.php 1.0.1 "O que mudou"
git add -A && git commit -m "v1.0.1" && git push origin main
```

O GitHub pode levar até 5 minutos para mostrar a versão nova ao sistema.

A pasta `sistema/dados/` (senha do banco, cópias e registros) nunca vai para o GitHub nem é tocada pela atualização.

## Requisitos

PHP 8.0 ou mais novo com PDO MySQL, cURL, Zip, OpenSSL e mbstring. MySQL 5.7 ou MariaDB 10.4 ou mais novos.

Usa [GSAP](https://gsap.com) (animações), [Phosphor](https://phosphoricons.com) (ícones), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) e as fontes Outfit e Figtree.
