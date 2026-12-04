// Turns a draw's results table into a PNG and hands it to the organizer: shared to an app on
// phones, copied to the clipboard on computers, downloaded when neither is allowed.
window.GMResultsImage = (() => {
  const display = '"Barlow Condensed", "Arial Narrow", sans-serif';
  const body = '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif';

  // rows: one array per row; the first cell is the row label. A cell that is null stays blank,
  // an empty string shows a dash (not drawn yet).
  async function render({ eyebrow, title, progress, headers, widths, rows, vs }) {
    await Promise.all([
      document.fonts.load(`800 40px ${display}`),
      document.fonts.load(`700 20px ${display}`),
      document.fonts.load(`600 22px ${body}`),
    ]).catch(() => {});
    const W = 1000, pad = 44, headH = 54, rowH = 60, topBar = 8;
    const tableTop = topBar + 136;
    const tableH = headH + rowH * rows.length;
    const H = tableTop + tableH + 76;
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    const fit = (text, max) => {
      if (ctx.measureText(text).width <= max) return text;
      while (text.length > 1 && ctx.measureText(text + '…').width > max) text = text.slice(0, -1);
      return text + '…';
    };
    const tracked = (text, x, y, spacing) => {
      for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + spacing; }
    };
    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    ctx.fillStyle = '#f4f7fb';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffc928';
    ctx.fillRect(0, 0, W, topBar);

    ctx.fillStyle = '#1d4fd8';
    ctx.font = `700 17px ${display}`;
    tracked(eyebrow, pad, topBar + 56, 2.5);
    ctx.fillStyle = '#0f1f38';
    ctx.font = `800 44px ${display}`;
    ctx.fillText(title, pad, topBar + 102);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5d6f85';
    ctx.font = `600 18px ${body}`;
    ctx.fillText(progress, W - pad, topBar + 100);
    ctx.textAlign = 'left';

    const tw = W - pad * 2;
    const cols = [];
    widths.reduce((x, w) => { cols.push(x); return x + tw * w; }, pad);
    const colW = widths.map(w => tw * w);
    ctx.save();
    roundRect(pad, tableTop, tw, tableH, 14);
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.fillRect(pad, tableTop, tw, tableH);
    ctx.fillStyle = '#0b2a8f';
    ctx.fillRect(pad, tableTop, tw, headH);
    ctx.fillStyle = '#fff';
    ctx.font = `700 19px ${display}`;
    headers.forEach((h, i) => tracked(h, cols[i] + 20, tableTop + 34, 2));
    rows.forEach((row, r) => {
      const y = tableTop + headH + rowH * r;
      if (r % 2) { ctx.fillStyle = '#f4f7fb'; ctx.fillRect(pad, y, tw, rowH); }
      ctx.fillStyle = '#dbe5ef';
      ctx.fillRect(pad, y, tw, 1);
      row.forEach((cell, i) => {
        if (cell === null) return;
        const empty = !cell;
        ctx.font = i === 0 ? `700 24px ${display}` : `${empty ? 400 : 600} 21px ${body}`;
        ctx.fillStyle = i === 0 ? '#0b2a8f' : empty ? '#a6b5c4' : '#0f1f38';
        const text = empty ? '—' : i === 0 ? cell.toUpperCase() : cell;
        ctx.fillText(fit(text, colW[i] - 36), cols[i] + 20, y + 39);
      });
      // A small "VS" between the two teams of a match, when both slots exist.
      if (vs && row[1] !== null && row[2] !== null) {
        ctx.fillStyle = '#e8ad00';
        ctx.font = `800 17px ${display}`;
        ctx.textAlign = 'center';
        ctx.fillText('VS', cols[2] - 4, y + 37);
        ctx.textAlign = 'left';
      }
    });
    ctx.restore();
    ctx.strokeStyle = '#dbe5ef';
    ctx.lineWidth = 1.5;
    roundRect(pad, tableTop, tw, tableH, 14);
    ctx.stroke();

    ctx.fillStyle = '#8a9bb0';
    ctx.font = `500 16px ${body}`;
    ctx.textAlign = 'center';
    ctx.fillText('goodminton2.github.io/goodminton-2026', W / 2, H - 30);
    return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('blob')), 'image/png'));
  }

  // Hands a picture to the organizer from a button holding a <span> label. makeBlob() is called
  // inside the click and returns a promise of the PNG, or null when there is nothing to show.
  function deliver(button, makeBlob, fileName, shareTitle) {
    const label = button.querySelector('span');
    const idle = label.textContent;
    button.addEventListener('click', async () => {
      const finish = text => {
        label.textContent = text;
        setTimeout(() => { label.textContent = idle; button.disabled = false; }, 2000);
      };
      const blobPromise = makeBlob();
      if (!blobPromise) return;
      button.disabled = true;
      label.textContent = 'Đang tạo ảnh…';
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
        try {
          const file = new File([await blobPromise], fileName, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: shareTitle });
            return finish('Đã chia sẻ ✓');
          }
        } catch (e) {
          if (e.name === 'AbortError') return finish(idle);
        }
      }
      try {
        // Safari only allows the write if it starts inside the click, so it is handed the pending blob.
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
        finish('Đã sao chép ảnh ✓');
      } catch (e) {
        try {
          const url = URL.createObjectURL(await blobPromise);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          finish('Đã tải ảnh về ✓');
        } catch (e2) {
          finish('Không tạo được ảnh');
        }
      }
    });
  }

  // spec() returns the render options at click time, or null.
  function attach(button, spec, fileName, shareTitle) {
    deliver(button, () => {
      const options = spec();
      return options && options.rows.length ? render(options) : null;
    }, fileName, shareTitle);
  }

  return { render, attach, deliver };
})();
