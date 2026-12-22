'use strict';
/* Entrada com digital, rosto ou PIN do aparelho (WebAuthn). */
const Digital = {
  b(s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); },
  s(b) { return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  async pode() { try { return isSecureContext && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } },
  /** O navegador recusa com vários nomes; para a pessoa só importa que não foi. */
  traduzir(e) { return e instanceof Recusa ? e : new Recusa(e.name === 'InvalidStateError' ? 'Este aparelho já está cadastrado.' : 'Digital não confirmada.'); },
  async cadastrar() {
    const o = await pedir('digital_preparar');
    jaVolto();
    try {
      const c = await navigator.credentials.create({ publicKey: {
        challenge: this.b(o.valor), rp: { id: o.dominio, name: 'VJ Finanças' }, user: { id: this.b(o.usuario.id), name: o.usuario.nome, displayName: o.usuario.exibir },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        excludeCredentials: o.existentes.map((id) => ({ type: 'public-key', id: this.b(id) })) } });
      const r = await pedir('digital_salvar', { desafio: o.desafio, credencial: this.s(c.rawId), cliente: this.s(c.response.clientDataJSON), autenticador: this.s(c.response.getAuthenticatorData()), chave: this.s(c.response.getPublicKey()) });
      try { localStorage.vjDigital = '1'; } catch { /* segue */ }
      return r;
    } catch (e) { throw this.traduzir(e); } finally { naoSaiu(); }
  },
  async entrar() {
    const o = await pedir('digital_pedir');
    jaVolto();
    try {
      const c = await navigator.credentials.get({ publicKey: { challenge: this.b(o.valor), rpId: o.dominio, userVerification: 'required', timeout: 60000 } });
      return await pedir('digital_entrar', { desafio: o.desafio, credencial: this.s(c.rawId), cliente: this.s(c.response.clientDataJSON), autenticador: this.s(c.response.authenticatorData), assinatura: this.s(c.response.signature) });
    } catch (e) { throw this.traduzir(e); } finally { naoSaiu(); }
  },
};
