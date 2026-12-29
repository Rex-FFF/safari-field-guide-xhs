/* Canvas 2D Museum Card & Passport Poster Generator (3:4, 750x1000) */
(function (w) {
  'use strict';

  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function drawRoundedRect(ctx, x, y, width, height, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    // Keep ASCII words intact while wrapping CJK characters naturally
    var tokens = String(text || '').match(/[A-Za-z0-9'\-]+|[\s]|./g) || [];
    var line = '';
    var lineCount = 0;
    var curY = y;
    for (var i = 0; i < tokens.length; i += 1) {
      var tok = tokens[i];
      if (line.length === 0 && tok === ' ') continue;
      var testLine = line + tok;
      if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
        lineCount += 1;
        if (lineCount >= maxLines) {
          ctx.fillText(line.replace(/\s+$/, '').slice(0, Math.max(1, line.length - 1)) + '…', x, curY);
          return curY + lineHeight;
        }
        ctx.fillText(line.replace(/\s+$/, ''), x, curY);
        line = tok === ' ' ? '' : tok;
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line.length > 0) {
      ctx.fillText(line.replace(/\s+$/, ''), x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  function formatDateShort(ts) {
    var d = new Date(ts);
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '.' + mm + '.' + dd;
  }

  function shortPark(full) {
    return String(full || '').replace(/\s*\([^)]*\)/g, '').trim();
  }

  async function renderSpeciesCard(species, latestSighting) {
    var canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 1000;
    var ctx = canvas.getContext('2d');

    // Warm parchment background + fine border
    ctx.fillStyle = '#F7F4ED';
    ctx.fillRect(0, 0, 750, 1000);
    ctx.strokeStyle = 'rgba(61, 90, 69, 0.22)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 28, 28, 694, 944, 24);
    ctx.stroke();

    // Header
    ctx.fillStyle = '#3D5A45';
    ctx.font = 'bold 24px "Songti SC", "STSong", Georgia, serif';
    ctx.fillText('SAFARI 博物志 · FIELD GUIDE', 56, 82);
    ctx.fillStyle = '#8A928C';
    ctx.font = '600 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('NO.' + species.no, 694, 82);
    ctx.textAlign = 'left';

    // Framed 16:9 hero artwork
    var heroImg = await loadImage(species.hero || species.thumb);
    var heroX = 52;
    var heroY = 108;
    var heroW = 646;
    var heroH = 363;
    ctx.save();
    drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 20);
    ctx.clip();
    ctx.fillStyle = species.card_tint || '#3D5A45';
    ctx.fillRect(heroX, heroY, heroW, heroH);
    if (heroImg) {
      ctx.drawImage(heroImg, heroX, heroY, heroW, heroH);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(31, 36, 33, 0.1)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 20);
    ctx.stroke();

    // IUCN pill
    var meta = w.SAFARI_DATA.iucnMeta[species.iucn_code];
    if (meta) {
      ctx.fillStyle = meta.color;
      drawRoundedRect(ctx, 52, 502, 168, 38, 19);
      ctx.fill();
      ctx.fillStyle = meta.textColor;
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(species.iucn_code + ' · ' + meta.zh, 72, 528);
    }

    // Names
    ctx.fillStyle = '#1F2421';
    ctx.font = 'bold 52px "Songti SC", "STSong", Georgia, serif';
    ctx.fillText(species.zh_name, 52, 608);

    ctx.fillStyle = '#6B675E';
    ctx.font = '500 24px sans-serif';
    ctx.fillText(species.en_name + '  (' + species.latin_name + ')', 52, 648);

    ctx.fillStyle = '#B85D3B';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(species.sw_name, 52, 702);
    var swW = ctx.measureText(species.sw_name).width;
    ctx.fillStyle = '#7A756D';
    ctx.font = '500 21px sans-serif';
    ctx.fillText('/ ' + species.sw_phonetic + ' /', 68 + swW, 699);

    // Story excerpt
    ctx.fillStyle = '#353D38';
    ctx.font = '400 23px sans-serif';
    drawWrappedText(ctx, species.story_text, 52, 756, 646, 36, 4);

    // Sighting strip footer
    ctx.fillStyle = '#E8EFEA';
    drawRoundedRect(ctx, 52, 878, 646, 66, 14);
    ctx.fill();
    ctx.fillStyle = '#2C4332';
    ctx.font = 'bold 21px sans-serif';
    if (latestSighting) {
      var parkLabel = species.is_sensitive_poaching
        ? '反盗猎保护 · 已隐藏坐标'
        : shortPark(latestSighting.park_tag);
      ctx.fillText(
        '✓ 已目击 · ' + formatDateShort(latestSighting.spotted_at) + ' · ' + parkLabel,
        74,
        919
      );
    } else {
      ctx.fillText('在小红书「非洲Safari图鉴」收藏 150 物种与双语发音', 74, 919);
    }

    var dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  }

  async function renderPassportCard(uniqueCount, totalCount, spottedMap, spottedSpeciesList) {
    var canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 1000;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#F7F4ED';
    ctx.fillRect(0, 0, 750, 1000);

    // Deep olive-green passport header
    var grad = ctx.createLinearGradient(0, 0, 750, 420);
    grad.addColorStop(0, '#3E5B46');
    grad.addColorStop(1, '#2C4332');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 750, 412);

    ctx.fillStyle = 'rgba(242, 236, 224, 0.82)';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('东非游猎集邮册 · SAFARI PASSPORT', 52, 76);

    ctx.fillStyle = '#F7F4ED';
    ctx.font = 'bold 58px "Songti SC", "STSong", Georgia, serif';
    ctx.fillText(uniqueCount + ' / ' + totalCount + ' 种已点亮', 52, 154);

    // 5 Big Five medallions
    var b5Order = w.SAFARI_DATA.bigFiveOrder;
    var b5Imgs = await Promise.all(
      b5Order.map(function (id) {
        return loadImage('./critical/big5/' + id + '.webp');
      })
    );
    var medSize = 114;
    var medGap = 19;
    var startX = 52;
    var medY = 230;

    for (var i = 0; i < b5Order.length; i += 1) {
      var mx = startX + i * (medSize + medGap);
      var lit = !!spottedMap[b5Order[i]];
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx + medSize / 2, medY + medSize / 2, medSize / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = lit ? '#FAF6EA' : 'rgba(250, 246, 234, 0.14)';
      ctx.fillRect(mx, medY, medSize, medSize);
      if (b5Imgs[i]) {
        ctx.globalAlpha = lit ? 1 : 0.34;
        ctx.drawImage(b5Imgs[i], mx, medY, medSize, medSize);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(mx + medSize / 2, medY + medSize / 2, medSize / 2, 0, Math.PI * 2);
      ctx.strokeStyle = lit ? '#D5BC8A' : 'rgba(242, 236, 224, 0.45)';
      ctx.lineWidth = lit ? 4 : 2;
      if (!lit && ctx.setLineDash) ctx.setLineDash([6, 5]);
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
    }

    // Stamp preview grid (up to 6 spotted species)
    ctx.fillStyle = '#1F2421';
    ctx.font = 'bold 26px "Songti SC", "STSong", Georgia, serif';
    ctx.fillText(spottedSpeciesList.length > 0 ? '最新点亮邮票' : '即将启程 · 精选物种', 52, 466);

    var showcase = spottedSpeciesList.length > 0
      ? spottedSpeciesList.slice(0, 6)
      : w.SAFARI_DATA.species.slice(0, 6);

    var thumbImgs = await Promise.all(
      showcase.map(function (sp) { return loadImage(sp.thumb); })
    );

    var colW = 204;
    var rowH = 196;
    for (var k = 0; k < showcase.length; k += 1) {
      var col = k % 3;
      var row = Math.floor(k / 3);
      var sx = 52 + col * (colW + 17);
      var sy = 492 + row * (rowH + 18);
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, sx, sy, colW, rowH, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(31, 36, 33, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, sx + 10, sy + 10, colW - 20, 104, 6);
      ctx.clip();
      ctx.fillStyle = showcase[k].card_tint || '#3D5A45';
      ctx.fillRect(sx + 10, sy + 10, colW - 20, 104);
      if (thumbImgs[k]) {
        ctx.drawImage(thumbImgs[k], sx + 10, sy + 10, colW - 20, 104);
      }
      ctx.restore();

      ctx.fillStyle = '#1F2421';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(showcase[k].zh_name, sx + colW / 2, sy + 146);
      ctx.fillStyle = '#B85D3B';
      ctx.font = '600 16px sans-serif';
      ctx.fillText(showcase[k].sw_name, sx + colW / 2, sy + 172);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#6B675E';
    ctx.font = '500 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Safari 博物志 · 非洲 150 物种双语离线图鉴', 375, 954);
    ctx.textAlign = 'left';

    var dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  }

  w.SafariPoster = {
    renderSpeciesCard: renderSpeciesCard,
    renderPassportCard: renderPassportCard,
  };
})(window);
