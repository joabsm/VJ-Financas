'use strict';
/* Foto de perfil: escolher, enquadrar e enviar já reduzida. */
function escolherFoto() {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = () => ok(i.files[0] || null);
    i.oncancel = () => ok(null);
    jaVolto();
    i.click();
  });
}
async function abrirImagem(arq, escala = (w, h) => Math.min(1, 1600 / Math.max(w, h))) {
  try {
    const b = await createImageBitmap(arq);
    // Fotos de câmera têm milhões de pontos: uma versão menor deixa o enquadramento leve.
    const k = escala(b.width, b.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(b, 0, 0, c.width, c.height);
    b.close?.();
    return c;
  } catch { throw new Recusa('Não consegui abrir esta imagem. Escolha outra.'); }
}
/** Devolve a foto quadrada em base64, ou null se fechar. */
function enquadrar(img) {
  return new Promise((ok) => {
    let r = null;
    const f = folha('Foto', html`<div class="forma"><div class="quadro-foto"><canvas width="640" height="640"></canvas></div>
      <label class="zoom">${ic('user')}<input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom">${ic('user')}</label><button type="button" class="bt cheio" data-ok>Usar foto</button></div>`, { classe: 'pequena', aoFechar: () => ok(r) });
    const c = $('canvas', f.el), x = c.getContext('2d'), z = $('input', f.el), T = 640, base = T / Math.min(img.width, img.height);
    let k = 1, px = 0, py = 0;
    const desenhar = () => {
      const w = img.width * base * k, h = img.height * base * k, mx = (w - T) / 2, my = (h - T) / 2;
      px = Math.max(-mx, Math.min(mx, px)); py = Math.max(-my, Math.min(my, py));
      x.fillStyle = '#fff'; x.fillRect(0, 0, T, T);
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (T - w) / 2 + px, (T - h) / 2 + py, w, h);
    };
    const zoom = (n) => { n = Math.max(1, Math.min(4, n)); px *= n / k; py *= n / k; k = n; z.value = n; desenhar(); };
    z.addEventListener('input', () => zoom(Number(z.value)));
    const dedos = new Map(), dist = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); });
    c.addEventListener('pointermove', (e) => {
      const a = dedos.get(e.pointerId);
      if (!a) return;
      const antes = dedos.size === 2 ? dist() : 0, esc = T / c.clientWidth;
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (dedos.size === 2) return zoom(k * dist() / Math.max(1, antes));
      px += (e.clientX - a[0]) * esc; py += (e.clientY - a[1]) * esc;
      desenhar();
    });
    ['pointerup', 'pointercancel'].forEach((n) => c.addEventListener(n, (e) => dedos.delete(e.pointerId)));
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(k * (e.deltaY < 0 ? 1.08 : .93)); }, { passive: false });
    desenhar();
    $('[data-ok]', f.el).addEventListener('click', () => {
      const s = document.createElement('canvas');
      s.width = s.height = 400;
      s.getContext('2d').drawImage(c, 0, 0, 400, 400);
      r = s.toDataURL('image/jpeg', .88).split(',')[1];
      f.fechar();
    });
  });
}
/** Fluxo completo. Devolve os dados novos ou null. */
async function trocarFoto() {
  const arq = await escolherFoto();
  if (!arq) return null;
  const imagem = await enquadrar(await abrirImagem(arq));
  return imagem ? pedir('foto_salvar', { imagem }) : null;
}
