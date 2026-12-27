'use strict';
/* Entrada com digital, rosto ou PIN do aparelho (WebAuthn). */
const Digital = {
  b(s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); },
  s(b) { return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  async pode() { try { return isSecureContext && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } },
  /** O que este aparelho guarda: se já tem digital cadastrada (vjDigital) e com qual ele abre (vjTrava). */
  ler(k) { try { return localStorage[k] || ''; } catch { return ''; } },
  por(k, v) { try { localStorage[k] = v; } catch { /* segue */ } },
  tem() { return this.ler('vjDigital') === '1'; },
  /** Até a 1.12.1 a digital cadastrada abria junto com o PIN, sem ter sido escolhida. */
  antiga() { try { return this.tem() && localStorage.vjTrava === undefined && !!VJ.e.eu?.pin && !VJ.e.eu.digital; } catch { return false; } },
  ligada() { return !!VJ.e.eu?.digital || this.antiga(); },
  /** O navegador recusa com vários nomes; para a pessoa só importa que não foi. */
  traduzir(e) { return e instanceof Recusa ? e : Object.assign(new Recusa(e.name === 'InvalidStateError' ? 'Este aparelho já está cadastrado.' : 'Digital não confirmada.'), { ja: e.name === 'InvalidStateError' }); },
  anotar(r) { if (r?.digital_id) { this.por('vjDigital', '1'); this.por('vjTrava', String(r.digital_id)); } return r; },

  async cadastrar() {
    const o = await pedir('digital_preparar');
    jaVolto();
    try {
      const c = await navigator.credentials.create({ publicKey: {
        challenge: this.b(o.valor), rp: { id: o.dominio, name: 'VJ Finanças' }, user: { id: this.b(o.usuario.id), name: o.usuario.nome, displayName: o.usuario.exibir },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        excludeCredentials: o.existentes.map((id) => ({ type: 'public-key', id: this.b(id) })) } });
      return this.anotar(await pedir('digital_salvar', { desafio: o.desafio, credencial: this.s(c.rawId), cliente: this.s(c.response.clientDataJSON), autenticador: this.s(c.response.getAuthenticatorData()), chave: this.s(c.response.getPublicKey()) }));
    } catch (e) { throw this.traduzir(e); } finally { naoSaiu(); }
  },
  /** Pede o dedo e devolve a prova assinada pelo aparelho. */
  async provar() {
    const o = await pedir('digital_pedir');
    jaVolto();
    try {
      const c = await navigator.credentials.get({ publicKey: { challenge: this.b(o.valor), rpId: o.dominio, userVerification: 'required', timeout: 60000,
        allowCredentials: (o.credenciais || []).map((id) => ({ type: 'public-key', id: this.b(id), transports: ['internal'] })) } });
      return { desafio: o.desafio, credencial: this.s(c.rawId), cliente: this.s(c.response.clientDataJSON), autenticador: this.s(c.response.authenticatorData), assinatura: this.s(c.response.signature) };
    } catch (e) { throw this.traduzir(e); } finally { naoSaiu(); }
  },
  async entrar(ligar = false) { return this.anotar(await pedir('digital_entrar', { ...await this.provar(), ligar })); },

  /** Passa a abrir com a digital neste aparelho. Devolve null quando a pessoa desiste. */
  async ligar(salvas) {
    if (salvas && this.tem()) {
      try { return await this.entrar(true); } catch (e) {
        if (e.tipo === 'rede') throw e;
        if (!await perguntar('Digital não confirmada', [{ nome: 'Cadastrar de novo', valor: 1, cl: 'cheio' }])) return null;
      }
    }
    try { return await this.cadastrar(); } catch (e) { if (e.ja) return this.entrar(true); throw e; }
  },
  /** Para desligar vale a própria digital; se ela não sair, a senha da conta. */
  async desligar() {
    let r = { eu: VJ.e.eu };
    if (VJ.e.eu.digital) {
      try { r = await pedir('digital_desligar', await this.provar()); } catch (e) {
        if (e.tipo === 'rede') throw e;
        r = await comSenha('Desligar a digital', (senha) => pedir('digital_desligar', { senha }));
      }
    }
    if (r) this.por('vjTrava', '');
    return r;
  },
  /** Entrou de novo com a senha: a escolha guardada neste aparelho volta a valer. */
  async voltar() {
    const id = Number(this.ler('vjTrava'));
    if (!id || VJ.e.eu.digital) return;
    const r = await pedir('digital_ligar', { id });
    VJ.e.eu.digital = r.eu.digital;
    if (r.sumiu) this.por('vjTrava', '');
  },
};
