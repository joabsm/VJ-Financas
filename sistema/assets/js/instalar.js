'use strict';
/* Instalação em dois passos: banco e conta. */
(() => {
  const falta = document.currentScript.dataset.falta;
  let banco = {};
  const pedirInst = async (d) => {
    let r;
    try { r = JSON.parse(await (await fetch('instalar.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-VJ': '1' }, body: JSON.stringify(d) })).text()); } catch { throw new Recusa('O servidor não respondeu. Recarregue a página.'); }
    if (!r.ok) throw new Recusa(r.erro, r.campo);
    return r;
  };
  por($('#app'), html`<div class="entrada"><div class="lado">${marca()}<div class="nome"><b>VJ</b> Finanças</div></div><main class="painel"><div></div></main></div>`);
  const p = $('.painel>div');
  const trocar = (m) => { por(p, m); if (!calmo) gsap.from(p.children, { y: 16, opacity: 0, duration: .4, stagger: .05, ease: 'power3.out', clearProps: 'all' }); };
  if (falta) { trocar(html`<h1>Falta na hospedagem</h1><ul class="novidades">${falta.split(', ').map((x) => html`<li>${ic('warning-circle')}<span>${x}</span></li>`)}</ul>`); return; }

  const passoBanco = () => {
    trocar(html`<h1>Banco de dados</h1><form class="forma" autocomplete="off">${campo('servidor', 'Servidor', { valor: banco.servidor, required: true, placeholder: 'sql123.infinityfree.com', autocapitalize: 'none', spellcheck: 'false' })}
      ${campo('banco', 'Banco', { valor: banco.banco, required: true, placeholder: 'if0_12345678_vj', autocapitalize: 'none', spellcheck: 'false' })}${campo('usuario', 'Usuário', { valor: banco.usuario, required: true, placeholder: 'if0_12345678', autocapitalize: 'none', spellcheck: 'false' })}
      ${campo('senha_banco', 'Senha', { tipo: 'password', olho: true, autocomplete: 'off' })}<button class="bt cheio" type="submit">Continuar</button></form>`);
    ligarForma($('form', p), async (d) => { banco = d; const r = await pedirInst(d); r.passo === 'conta' ? passoConta() : location.replace('./'); });
  };
  const passoConta = () => {
    trocar(html`<h1>Sua conta</h1><form class="forma">${campo('nome', 'Nome', { required: true, maxlength: 80, autocomplete: 'name' })}${campo('email', 'E-mail', { tipo: 'email', required: true, autocomplete: 'username' })}${senhaCampo('senha', 'Senha', 'new-password')}<button class="bt cheio" type="submit">Instalar</button></form>`);
    ligarForma($('form', p), async (d) => {
      const r = await pedirInst({ ...banco, ...d, criar: true });
      if (!r.codigo) return location.replace('./');
      trocar(html`<h1>Código de recuperação</h1><div class="forma"><div class="codigo">${r.codigo}</div><p style="font-weight:500">Guarde em local seguro</p><button type="button" class="bt leve" data-c>${ic('copy')}Copiar</button><a class="bt cheio" href="./" style="text-decoration:none">Abrir o VJ Finanças</a></div>`);
      $('[data-c]', p).onclick = () => copiar(r.codigo);
    });
  };
  passoBanco();
})();
