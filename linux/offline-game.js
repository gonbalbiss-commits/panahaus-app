// Minijuego de "sin conexión": la casita atrapa señales de wifi y esquiva nubes con rayo.
// Uso: const juego = PanaGame.start(canvas, { onScore(score, best, lives) {} }); juego.stop(); juego.won(texto);
(() => {
  const W = 640, H = 300;
  function start(cv, opts = {}) {
    const g = cv.getContext('2d');
    cv.width = W; cv.height = H;
    let x = W / 2, keys = {}, items = [], parts = [], score = 0, lives = 3, t = 0, over = false, done = null, raf = 0;
    let best = 0;
    try { best = Number(localStorage.getItem('ph-game-best') || 0); } catch {}
    const report = () => opts.onScore && opts.onScore(score, best, lives);
    const move = cx => { const r = cv.getBoundingClientRect(); x = (cx - r.left) * W / r.width; };
    const onMouse = e => move(e.clientX);
    const onTouch = e => { move(e.touches[0].clientX); e.preventDefault(); };
    const onDown = e => { keys[e.key] = true; if (over && (e.key === ' ' || e.key === 'Enter')) reset(); };
    const onUp = e => { keys[e.key] = false; };
    const onClick = () => { if (over) reset(); };
    cv.addEventListener('mousemove', onMouse);
    cv.addEventListener('touchmove', onTouch, { passive: false });
    cv.addEventListener('click', onClick);
    addEventListener('keydown', onDown);
    addEventListener('keyup', onUp);
    function reset() { items = []; score = 0; lives = 3; over = false; report(); }
    function spawn() { items.push({ x: 30 + Math.random() * (W - 60), y: -20, v: 1.6 + Math.random() * 1.4 + score * 0.03, bad: Math.random() < 0.28, r: Math.random() * 6 }); }
    function house(cx, cy) {
      g.fillStyle = '#F4C0D1'; g.beginPath(); g.moveTo(cx - 34, cy); g.lineTo(cx, cy - 28); g.lineTo(cx + 34, cy); g.closePath(); g.fill();
      g.fillStyle = '#EEEDFE'; g.fillRect(cx - 26, cy, 52, 30);
      g.fillStyle = '#7F77DD'; g.fillRect(cx - 7, cy + 12, 14, 18);
      g.fillStyle = '#FAC775'; g.fillRect(cx - 21, cy + 6, 9, 9); g.fillRect(cx + 12, cy + 6, 9, 9);
    }
    function wifi(cx, cy) {
      g.strokeStyle = '#5DCAA5'; g.lineWidth = 3; g.lineCap = 'round';
      for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(cx, cy, i * 6, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
      g.fillStyle = '#5DCAA5'; g.beginPath(); g.arc(cx, cy, 2.5, 0, Math.PI * 2); g.fill();
    }
    function cloud(cx, cy) {
      g.fillStyle = '#888780';
      [[0, 0, 11], [-11, 4, 8], [11, 4, 8]].forEach(([a, b, r]) => { g.beginPath(); g.arc(cx + a, cy + b, r, 0, Math.PI * 2); g.fill(); });
      g.strokeStyle = '#F09595'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 3, cy + 12); g.lineTo(cx + 3, cy + 18); g.lineTo(cx - 2, cy + 24); g.stroke();
    }
    function burst(px, py, col) { for (let i = 0; i < 10; i++) parts.push({ x: px, y: py, vx: (Math.random() - .5) * 5, vy: (Math.random() - .8) * 4, life: 30, col }); }
    function loop() {
      t++;
      if (keys.ArrowLeft) x -= 7; if (keys.ArrowRight) x += 7;
      x = Math.max(36, Math.min(W - 36, x));
      g.clearRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(206,203,246,' + (0.15 + 0.15 * Math.sin(t / 30 + i)) + ')'; g.fillRect((i * 97) % W, (i * 53) % (H - 60), 2, 2); }
      g.fillStyle = '#534AB7'; g.fillRect(0, H - 22, W, 22);
      if (!over && !done && t % Math.max(18, 45 - score) === 0) spawn();
      for (const it of items) {
        it.y += it.v;
        if (it.bad) cloud(it.x, it.y); else wifi(it.x, it.y + Math.sin(t / 8 + it.r) * 2);
        if (!it.hit && it.y > H - 78 && it.y < H - 40 && Math.abs(it.x - x) < 38) {
          it.hit = true;
          if (it.bad) { lives--; burst(it.x, it.y, '#F09595'); if (lives <= 0) over = true; }
          else { score++; burst(it.x, it.y, '#5DCAA5'); }
          if (score > best) { best = score; try { localStorage.setItem('ph-game-best', String(best)); } catch {} }
          report();
        }
      }
      items = items.filter(it => !it.hit && it.y < H + 30);
      for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += .15; p.life--; g.globalAlpha = p.life / 30; g.fillStyle = p.col; g.fillRect(p.x, p.y, 3, 3); }
      g.globalAlpha = 1; parts = parts.filter(p => p.life > 0);
      house(x, H - 52);
      g.textAlign = 'center';
      if (over && !done) { g.fillStyle = '#EEEDFE'; g.font = '600 20px sans-serif'; g.fillText('¡Te ganaron las nubes!', W / 2, 120); g.font = '14px sans-serif'; g.fillStyle = '#AFA9EC'; g.fillText('Tocá o apretá espacio para jugar de nuevo', W / 2, 146); }
      if (done) { g.fillStyle = '#EEEDFE'; g.font = '600 22px sans-serif'; g.fillText('¡Volvió la conexión!', W / 2, 120); g.font = '14px sans-serif'; g.fillStyle = '#9FE1CB'; g.fillText(done, W / 2, 146); }
      raf = requestAnimationFrame(loop);
    }
    report();
    loop();
    return {
      won(text) { done = text || `Atrapaste ${score} señales.`; items = []; },
      stop() {
        cancelAnimationFrame(raf);
        cv.removeEventListener('mousemove', onMouse); cv.removeEventListener('touchmove', onTouch); cv.removeEventListener('click', onClick);
        removeEventListener('keydown', onDown); removeEventListener('keyup', onUp);
      },
    };
  }
  window.PanaGame = { start };
})();
