/* Species Detail Overlay — Option A Museum Framed Card, Audio, IUCN, 3 Tabs, Lookalikes, Check-in & Share */
(function (w) {
  'use strict';

  var IUCN_PILL_STYLE = {
    LC: { activeBg: '#58BE6A', activeText: '#FFFFFF', idleBg: '#CBEAD0', idleText: '#FFFFFF', headerColor: '#3B9B48' },
    NT: { activeBg: '#B8D432', activeText: '#1F2421', idleBg: '#E6F0B6', idleText: '#8A9255', headerColor: '#7D9A18' },
    VU: { activeBg: '#F4DC35', activeText: '#1F2421', idleBg: '#FBF1AE', idleText: '#9B8936', headerColor: '#B8960B' },
    EN: { activeBg: '#ED7D3A', activeText: '#FFFFFF', idleBg: '#F5C6A5', idleText: '#FFFFFF', headerColor: '#D96B27' },
    CR: { activeBg: '#DF5255', activeText: '#FFFFFF', idleBg: '#EFAEB0', idleText: '#FFFFFF', headerColor: '#C93535' },
  };

  var currentSpecies = null;
  var activeTab = 'story';
  var unsubAudio = null;
  var tempPhotos = [];

  function findSpecies(id) {
    var list = w.SAFARI_DATA.species;
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return list[0] || null;
  }

  function shortPark(full) {
    return String(full || '').replace(/\s*\([^)]*\)/g, '').trim();
  }

  function buildHeroBadge(sp) {
    if (sp.collections && sp.collections.length > 0) {
      var list = w.SAFARI_DATA.collections;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].key === sp.collections[0]) {
          return list[i].label + ' · ' + list[i].enLabel;
        }
      }
    }
    if (sp.taxonomy_group === 'bird') return '草原飞羽 · Safari Bird';
    if (sp.taxonomy_group === 'reptile_invertebrate') return '爬行与小生物 · Safari';
    return '东非兽类 · Mammal';
  }

  function parseMetrics(sizeMetrics) {
    var raw = String(sizeMetrics || '').split('·');
    var prefixes = [
      [/^肩高仅\s*/, '典型肩高'],
      [/^肩高\s*/, '典型肩高'],
      [/^幼虫体长约\s*/, '幼虫体长'],
      [/^体长（含尾）\s*/, '体长（含尾）'],
      [/^体长约\s*/, '典型体长'],
      [/^体长\s*/, '典型体长'],
      [/^身高可达\s*/, '典型身高'],
      [/^身高\s*/, '典型身高'],
      [/^站高约\s*/, '典型站高'],
      [/^站高\s*/, '典型站高'],
      [/^背甲长\s*/, '背甲长度'],
      [/^体重不足\s*/, '成年体重'],
      [/^体重约\s*/, '成年体重'],
      [/^体重\s*/, '成年体重'],
      [/^翼展可达\s*/, '典型翼展'],
      [/^翼展逾\s*/, '典型翼展'],
      [/^翼展约\s*/, '典型翼展'],
      [/^翼展\s*/, '典型翼展'],
      [/^角螺旋伸展可达\s*/, '典型角长'],
      [/^角长可达\s*/, '典型角长'],
    ];
    var out = [];
    for (var i = 0; i < raw.length && out.length < 2; i += 1) {
      var part = raw[i].trim();
      if (!part) continue;
      var matched = false;
      for (var p = 0; p < prefixes.length; p += 1) {
        if (prefixes[p][0].test(part)) {
          out.push({
            label: prefixes[p][1],
            value: part.replace(prefixes[p][0], '').trim() || part,
          });
          matched = true;
          break;
        }
      }
      if (!matched) out.push({ label: '体型特征', value: part });
    }
    return out;
  }

  function buildBehaviorCards(sp) {
    if (sp.safety_note.indexOf('假冲锋') >= 0 && sp.safety_note.indexOf('真攻击') >= 0) {
      return {
        amberTitle: '⚠ 虚张声势（假冲锋）',
        amberBody: '双耳向外展开、高抬头、扬尘并伴随响亮嘶鸣，通常会急停，多为警告威慑。',
        redTitle: '⛔ 真实攻击（高危红线）',
        redBody: '保持沉默、双耳紧贴脑后、象鼻向内卷起并持续加速靠近；务必远离发情公象（Musth）与带幼崽母象。',
      };
    }
    return {
      amberTitle: '⚠ 活动规律与现场辨识',
      amberBody: sp.active_period + '。' + sp.id_tips,
      redTitle: sp.is_sensitive_poaching ? '⛔ 反盗猎与安全红线' : '⛔ 野外安全红线',
      redBody: sp.safety_note,
    };
  }

  function buildSlangVM(sp) {
    var slang = String(sp.guide_slang || '').trim();
    var m = slang.match(/^([^（(]+)[（(](.+)[）)]$/);
    if (m) {
      return {
        kicker: '向导无线电暗号 · RADIO SLANG',
        term: m[1].trim(),
        desc: '意为“' + m[2].trim() + '” —— 东非向导在对讲机中用来指代' + sp.zh_name + '的暗语。',
      };
    }
    if (slang) {
      return {
        kicker: '向导现场昵称 · SAFARI SLANG',
        term: slang,
        desc: '东非向导在游猎车上常用来称呼' + sp.zh_name + '的趣味外号（斯瓦希里语本名为 ' + sp.sw_name + '）。',
      };
    }
    return {
      kicker: '向导无线电呼号 · RADIO CALL',
      term: sp.sw_alt ? (sp.sw_name + ' / ' + sp.sw_alt) : sp.sw_name,
      desc: '东非向导在对讲机通报' + sp.zh_name + '位置时的标准斯瓦希里语呼号，重音读作 /' + sp.sw_phonetic + '/。',
    };
  }

  function getLookalikeContext(speciesId) {
    var groups = w.SAFARI_DATA.lookalikeGroups || [];
    for (var i = 0; i < groups.length; i += 1) {
      var g = groups[i];
      var selfEntry = null;
      var peers = [];
      for (var j = 0; j < g.entries.length; j += 1) {
        if (g.entries[j].id === speciesId) {
          selfEntry = g.entries[j];
        } else {
          peers.push(g.entries[j]);
        }
      }
      if (selfEntry && peers.length > 0) {
        return { groupTitle: g.groupTitle, selfEntry: selfEntry, peers: peers };
      }
    }
    return null;
  }

  function openPhoneticModal(sp, lang) {
    var wrap = document.createElement('div');
    var p = document.createElement('p');
    p.className = 'confirm-msg';
    p.textContent = lang === 'sw'
      ? ('斯瓦希里语：' + sp.sw_name + '（重音跟读：/' + sp.sw_phonetic + '/）')
      : ('英文名：' + sp.en_name + '（拉丁学名：' + sp.latin_name + '）');
    wrap.appendChild(p);
    var tip = document.createElement('p');
    tip.className = 'empty-sub';
    tip.style.textAlign = 'left';
    tip.textContent = '当前环境语音未能自动播放，请先对照重音拼读；在小红书真机内打开可离线收听双语发音。';
    wrap.appendChild(tip);
    w.SafariApp.openSheet({
      title: lang === 'sw' ? '斯瓦希里语跟读卡' : '英文名称参考',
      content: wrap,
    });
  }

  function openCompareModal(sp, selfEntry, peerEntry) {
    var peerSp = findSpecies(peerEntry.id);
    if (!peerSp) return;

    var wrap = document.createElement('div');
    wrap.className = 'sheet-scroll';

    var cols = document.createElement('div');
    cols.className = 'cmp-cols';

    function makeCol(s, tagText, isPeer) {
      var col = document.createElement('div');
      col.className = 'cmp-col';
      var tag = document.createElement('span');
      tag.className = 'cmp-tag' + (isPeer ? ' peer' : '');
      tag.textContent = tagText;
      var box = document.createElement('div');
      box.className = 'ratio-16x9';
      box.style.borderRadius = '6px';
      box.style.backgroundColor = s.card_tint || '#3D5A45';
      var im = document.createElement('img');
      im.src = s.thumb;
      im.alt = s.zh_name;
      box.appendChild(im);
      var nm = document.createElement('span');
      nm.className = 'cmp-name';
      nm.textContent = s.zh_name;
      var sw = document.createElement('span');
      sw.className = 'cmp-sw';
      sw.textContent = s.sw_name;
      col.appendChild(tag);
      col.appendChild(box);
      col.appendChild(nm);
      col.appendChild(sw);
      return col;
    }

    cols.appendChild(makeCol(sp, '本种', false));
    cols.appendChild(makeCol(peerSp, '易混对照', true));
    wrap.appendChild(cols);

    function addSection(label, leftTxt, rightTxt, muted) {
      var sec = document.createElement('div');
      sec.className = 'cmp-section';
      var lbl = document.createElement('span');
      lbl.className = 'cmp-sec-lbl';
      lbl.textContent = label;
      var split = document.createElement('div');
      split.className = 'cmp-split';
      var l = document.createElement('div');
      l.className = 'cmp-cell' + (muted ? ' muted' : '');
      l.textContent = leftTxt;
      var r = document.createElement('div');
      r.className = 'cmp-cell' + (muted ? ' muted' : '');
      r.textContent = rightTxt;
      split.appendChild(l);
      split.appendChild(r);
      sec.appendChild(lbl);
      sec.appendChild(split);
      wrap.appendChild(sec);
    }

    addSection('核心区别', selfEntry.keyTrait, peerEntry.keyTrait, false);
    addSection('一眼速分技巧', selfEntry.spotTip, peerEntry.spotTip, true);
    addSection('体型指标', sp.size_metrics, peerSp.size_metrics, true);

    var cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'btn-primary submit-btn-full touchable';
    cta.style.marginTop = '6px';
    cta.textContent = '查看「' + peerSp.zh_name + '」完整图鉴 ›';
    cta.addEventListener('click', function () {
      w.SafariApp.closeModal();
      open(peerSp.id);
    });
    wrap.appendChild(cta);

    w.SafariApp.openSheet({
      title: sp.zh_name + ' vs ' + peerSp.zh_name,
      content: wrap,
    });
  }

  function openCheckinModal(sp) {
    tempPhotos = [];
    var parks = w.SAFARI_DATA.presetParks;
    var defaultPark = (sp.parks && sp.parks.length > 0) ? sp.parks[0] : parks[0];
    var defaultIdx = Math.max(0, parks.indexOf(defaultPark));

    var form = document.createElement('div');
    form.className = 'sheet-scroll';

    // 保护区选择
    var parkGroup = document.createElement('div');
    parkGroup.className = 'form-item';
    var parkLbl = document.createElement('label');
    parkLbl.className = 'form-label';
    parkLbl.textContent = '目击保护区';
    var parkSel = document.createElement('select');
    parkSel.className = 'park-select';
    for (var i = 0; i < parks.length; i += 1) {
      var opt = document.createElement('option');
      opt.value = parks[i];
      opt.textContent = parks[i];
      if (i === defaultIdx) opt.selected = true;
      parkSel.appendChild(opt);
    }
    parkGroup.appendChild(parkLbl);
    parkGroup.appendChild(parkSel);
    form.appendChild(parkGroup);

    // 游猎笔记
    var noteGroup = document.createElement('div');
    noteGroup.className = 'form-item';
    var noteHead = document.createElement('div');
    noteHead.className = 'form-label-row';
    var noteLbl = document.createElement('label');
    noteLbl.className = 'form-label inline';
    noteLbl.textContent = '游猎笔记（可选）';
    var counter = document.createElement('span');
    counter.className = 'note-counter';
    counter.textContent = '0/200';
    noteHead.appendChild(noteLbl);
    noteHead.appendChild(counter);

    var textarea = document.createElement('textarea');
    textarea.className = 'note-input';
    textarea.maxLength = 200;
    textarea.placeholder = '记录光线、族群数量或有趣瞬间…';
    textarea.addEventListener('input', function () {
      counter.textContent = textarea.value.length + '/200';
      if (textarea.value.trim().length > 0 || tempPhotos.length > 0) {
        w.SafariEnv.setCloseRetentionEnabled(true);
      }
    });
    noteGroup.appendChild(noteHead);
    noteGroup.appendChild(textarea);
    form.appendChild(noteGroup);

    // 实拍照片上传
    var photoGroup = document.createElement('div');
    photoGroup.className = 'form-item';
    var photoLbl = document.createElement('span');
    photoLbl.className = 'form-label';
    photoLbl.textContent = '实拍照片（可选，最多 3 张）';
    var photoGrid = document.createElement('div');
    photoGrid.className = 'photo-grid';

    function renderPhotos() {
      photoGrid.textContent = '';
      for (var p = 0; p < tempPhotos.length; p += 1) {
        (function (idx, url) {
          var th = document.createElement('div');
          th.className = 'photo-thumb';
          var im = document.createElement('img');
          im.src = url;
          im.alt = '实拍照片 ' + (idx + 1);
          im.addEventListener('click', function () {
            w.SafariApp.openLightbox(url);
          });
          var del = document.createElement('button');
          del.type = 'button';
          del.className = 'thumb-del';
          del.textContent = '✕';
          del.addEventListener('click', function (ev) {
            ev.stopPropagation();
            tempPhotos.splice(idx, 1);
            renderPhotos();
          });
          th.appendChild(im);
          th.appendChild(del);
          photoGrid.appendChild(th);
        })(p, tempPhotos[p]);
      }

      if (tempPhotos.length < 3) {
        var addLbl = document.createElement('label');
        addLbl.className = 'photo-add-label touchable';
        addLbl.textContent = '+';
        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.multiple = true;
        fileInput.className = 'photo-file-input';
        fileInput.addEventListener('change', async function () {
          var files = fileInput.files;
          if (!files || files.length === 0) return;
          var remain = 3 - tempPhotos.length;
          var count = Math.min(remain, files.length);
          w.SafariApp.showToast('正在压缩照片…');
          for (var f = 0; f < count; f += 1) {
            try {
              var jpegUrl = await w.SafariStore.readFileAsCompressedJpeg(files[f], 1080, 0.8);
              tempPhotos.push(jpegUrl);
            } catch (err) {
              w.SafariApp.showToast('部分照片读取失败');
            }
          }
          if (tempPhotos.length > 0) {
            w.SafariEnv.setCloseRetentionEnabled(true);
          }
          renderPhotos();
        });
        addLbl.appendChild(fileInput);
        photoGrid.appendChild(addLbl);
      }
    }

    renderPhotos();
    photoGroup.appendChild(photoLbl);
    photoGroup.appendChild(photoGrid);
    form.appendChild(photoGroup);

    if (sp.is_sensitive_poaching) {
      var warn = document.createElement('div');
      warn.className = 'privacy-warn';
      warn.textContent = '反盗猎隐私保护：该物种打卡仅保存在本地私有记录中，绝不公开位置。';
      form.appendChild(warn);
    }

    var submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'btn-primary submit-btn-full touchable';
    submitBtn.textContent = '确认盖章打卡';
    submitBtn.addEventListener('click', async function () {
      submitBtn.disabled = true;
      var res = await w.SafariStore.addSighting({
        species_id: sp.id,
        park_tag: parkSel.value,
        note: textarea.value,
        tempPhotos: tempPhotos,
      });
      tempPhotos = [];
      w.SafariEnv.setCloseRetentionEnabled(false);
      w.SafariApp.closeModal();
      render();
      w.SafariCatalog.render();
      if (res.persisted) {
        w.SafariApp.showToast('打卡成功 · 已本地保存');
      } else {
        w.SafariApp.showToast('已记录（请在小红书 9.46+ 持久化保存）');
      }
    });
    form.appendChild(submitBtn);

    w.SafariApp.openSheet({
      title: '记录目击 · ' + sp.zh_name,
      content: form,
      onClose: function () {
        w.SafariEnv.setCloseRetentionEnabled(false);
      },
    });
  }

  function updatePlayingButtons(playingKey) {
    var btns = document.querySelectorAll('#view-detail .audio-btn');
    for (var i = 0; i < btns.length; i += 1) {
      var key = btns[i].getAttribute('data-audio-key');
      btns[i].classList.toggle('playing', Boolean(playingKey && key === playingKey));
    }
  }

  function render() {
    var root = document.getElementById('view-detail');
    var sp = currentSpecies;
    if (!root || !sp) return;

    var sightings = w.SafariStore.getSightingsBySpecies(sp.id);
    var inner = document.createElement('div');
    inner.className = 'detail-inner';

    // 顶部安全导航栏（方案 A：导航与画框彻底分离）
    var navBar = document.createElement('div');
    navBar.className = 'detail-nav-bar';
    var backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'detail-back-btn touchable';
    backBtn.setAttribute('aria-label', '返回图鉴');
    backBtn.textContent = '‹';
    backBtn.addEventListener('click', close);

    var navActions = document.createElement('div');
    navActions.className = 'detail-nav-actions';
    var shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'detail-share-btn touchable';
    shareBtn.textContent = '分享博物卡';
    shareBtn.addEventListener('click', async function () {
      w.SafariApp.showToast('正在绘制博物卡…');
      var dataUrl = await w.SafariPoster.renderSpeciesCard(sp, sightings[0] || null);
      w.SafariApp.openShareModal({
        dataUrl: dataUrl,
        title: sp.zh_name + ' · ' + sp.sw_name,
        content: '在非洲 Safari 博物志发现「' + sp.zh_name + '」（斯瓦希里语：' + sp.sw_name + ' / ' + sp.sw_phonetic + '）\n#非洲Safari #野生动物图鉴 #博物志',
      });
    });
    navActions.appendChild(shareBtn);

    navBar.appendChild(backBtn);
    navBar.appendChild(navActions);
    inner.appendChild(navBar);

    // 方案 A：16:9 博物馆装裱画框卡片（先显 thumb，就绪后无缝切换 hero）
    var frameWrap = document.createElement('div');
    frameWrap.className = 'hero-frame-wrap';
    var heroStage = document.createElement('div');
    heroStage.className = 'hero-stage';
    var heroRatio = document.createElement('div');
    heroRatio.className = 'ratio-16x9';
    heroRatio.style.backgroundColor = sp.card_tint || '#3D5A45';

    var heroImg = document.createElement('img');
    heroImg.src = sp.thumb;
    heroImg.alt = sp.zh_name;
    var hdLoader = new Image();
    hdLoader.onload = function () {
      if (currentSpecies && currentSpecies.id === sp.id) {
        heroImg.src = sp.hero;
      }
    };
    hdLoader.src = sp.hero;
    heroRatio.appendChild(heroImg);

    var badge = document.createElement('span');
    badge.className = 'hero-collection-pill';
    badge.textContent = buildHeroBadge(sp);
    heroRatio.appendChild(badge);
    heroStage.appendChild(heroRatio);
    frameWrap.appendChild(heroStage);
    inner.appendChild(frameWrap);

    // 正文区
    var body = document.createElement('div');
    body.className = 'detail-body';

    // 标题行：中文名 + 内联打卡按钮
    var titleBlock = document.createElement('div');
    titleBlock.className = 'title-block';
    var headRow = document.createElement('div');
    headRow.className = 'title-head-row';
    var zh = document.createElement('h2');
    zh.className = 'sp-zh';
    zh.textContent = sp.zh_name;
    var checkinBtn = document.createElement('button');
    checkinBtn.type = 'button';
    checkinBtn.className = 'inline-checkin-btn touchable' + (sightings.length > 0 ? ' spotted' : '');
    checkinBtn.textContent = sightings.length > 0 ? '✓ 已目击 · 再记一条' : '+ 打卡目击';
    checkinBtn.addEventListener('click', function () {
      openCheckinModal(sp);
    });
    headRow.appendChild(zh);
    headRow.appendChild(checkinBtn);
    titleBlock.appendChild(headRow);

    var enLine = document.createElement('div');
    enLine.className = 'sp-en';
    enLine.textContent = sp.en_name;
    var latinSpan = document.createElement('span');
    latinSpan.className = 'sp-latin';
    latinSpan.textContent = sp.latin_name;
    enLine.appendChild(latinSpan);
    titleBlock.appendChild(enLine);
    body.appendChild(titleBlock);

    // 双语发音卡
    var pronCard = document.createElement('div');
    pronCard.className = 'surface-card pron-card';
    var pronHead = document.createElement('div');
    pronHead.className = 'pron-head';
    var pronMain = document.createElement('div');
    pronMain.className = 'pron-main';
    var swWord = document.createElement('span');
    swWord.className = 'sw-word';
    swWord.textContent = sp.sw_name;
    var swPh = document.createElement('span');
    swPh.className = 'sw-phonetic';
    swPh.textContent = sp.sw_phonetic;
    pronMain.appendChild(swWord);
    pronMain.appendChild(swPh);
    pronHead.appendChild(pronMain);
    if (sp.sw_alt) {
      var swAlt = document.createElement('span');
      swAlt.className = 'sw-alt';
      swAlt.textContent = '亦称 ' + sp.sw_alt;
      pronHead.appendChild(swAlt);
    }
    pronCard.appendChild(pronHead);

    var audioRow = document.createElement('div');
    audioRow.className = 'audio-btn-row';
    var langs = [
      { lang: 'sw', label: '斯瓦希里语', src: sp.audio_sw },
      { lang: 'en', label: '英语发音', src: sp.audio_en },
    ];
    for (var l = 0; l < langs.length; l += 1) {
      (function (item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        var key = sp.id + '_' + item.lang;
        btn.className = 'audio-btn touchable' + (w.SafariAudio.getPlayingKey() === key ? ' playing' : '');
        btn.setAttribute('data-audio-key', key);
        var gl = document.createElement('span');
        gl.className = 'audio-glyph';
        gl.textContent = '🔊';
        var tx = document.createElement('span');
        tx.textContent = item.label;
        btn.appendChild(gl);
        btn.appendChild(tx);
        btn.addEventListener('click', function () {
          w.SafariAudio.play(key, item.src, function () {
            openPhoneticModal(sp, item.lang);
          });
        });
        audioRow.appendChild(btn);
      })(langs[l]);
    }
    pronCard.appendChild(audioRow);
    body.appendChild(pronCard);

    // IUCN 红色名录卡
    var meta = w.SAFARI_DATA.iucnMeta[sp.iucn_code];
    var headerStyle = IUCN_PILL_STYLE[sp.iucn_code] || { headerColor: '#6E6A63' };
    var iucnCard = document.createElement('div');
    iucnCard.className = 'surface-card iucn-card';
    var iucnHead = document.createElement('div');
    iucnHead.className = 'iucn-head';
    var iucnTitle = document.createElement('span');
    iucnTitle.className = 'iucn-title';
    iucnTitle.textContent = 'IUCN 红色名录';
    var iucnStatus = document.createElement('span');
    iucnStatus.className = 'iucn-status';
    iucnStatus.style.color = headerStyle.headerColor;
    iucnStatus.textContent = sp.iucn_code + ' · ' + meta.zh + ' (' + meta.en + ')';
    iucnHead.appendChild(iucnTitle);
    iucnHead.appendChild(iucnStatus);
    iucnCard.appendChild(iucnHead);

    var iucnBar = document.createElement('div');
    iucnBar.className = 'iucn-bar';
    var order = w.SAFARI_DATA.iucnOrder;
    for (var k = 0; k < order.length; k += 1) {
      var code = order[k];
      var st = IUCN_PILL_STYLE[code];
      var isActive = code === sp.iucn_code;
      var pill = document.createElement('span');
      pill.className = 'iucn-pill-item' + (isActive ? ' active' : '');
      pill.style.backgroundColor = isActive ? st.activeBg : st.idleBg;
      pill.style.color = isActive ? st.activeText : st.idleText;
      pill.textContent = code;
      iucnBar.appendChild(pill);
    }
    iucnCard.appendChild(iucnBar);
    if (sp.iucn_summary) {
      var sumEl = document.createElement('p');
      sumEl.className = 'iucn-summary-txt';
      sumEl.textContent = sp.iucn_summary;
      iucnCard.appendChild(sumEl);
    }
    body.appendChild(iucnCard);

    // 三页签切换条
    var segTrack = document.createElement('div');
    segTrack.className = 'seg-track';
    var tabs = [
      { key: 'story', label: '故事与档案' },
      { key: 'behavior', label: '行为与安全' },
      { key: 'slang', label: '向导黑话' },
    ];
    for (var t = 0; t < tabs.length; t += 1) {
      (function (tab) {
        var tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'seg-tab touchable' + (activeTab === tab.key ? ' active' : '');
        tb.textContent = tab.label;
        tb.addEventListener('click', function () {
          if (activeTab !== tab.key) {
            activeTab = tab.key;
            var scrollTop = root.scrollTop;
            render();
            root.scrollTop = scrollTop;
          }
        });
        segTrack.appendChild(tb);
      })(tabs[t]);
    }
    body.appendChild(segTrack);

    // 页签内容卡
    var tabCard = document.createElement('div');
    tabCard.className = 'surface-card tab-card';

    if (activeTab === 'story') {
      var metrics = parseMetrics(sp.size_metrics);
      if (metrics.length > 0) {
        var mg = document.createElement('div');
        mg.className = 'metrics-grid';
        for (var mi = 0; mi < metrics.length; mi += 1) {
          var mb = document.createElement('div');
          mb.className = 'metric-box';
          var ml = document.createElement('span');
          ml.className = 'metric-lbl';
          ml.textContent = metrics[mi].label;
          var mv = document.createElement('span');
          mv.className = 'metric-val';
          mv.textContent = metrics[mi].value;
          mb.appendChild(ml);
          mb.appendChild(mv);
          mg.appendChild(mb);
        }
        tabCard.appendChild(mg);
      }

      var story = document.createElement('p');
      story.className = 'story-text';
      story.textContent = sp.story_text;
      tabCard.appendChild(story);

      // 易混物种对比模块
      var lk = getLookalikeContext(sp.id);
      if (lk) {
        var lkBox = document.createElement('div');
        lkBox.className = 'lookalike-box';
        var lkHead = document.createElement('div');
        lkHead.className = 'lk-head';
        var lkTitle = document.createElement('span');
        lkTitle.className = 'lk-title';
        lkTitle.textContent = lk.groupTitle;
        var lkHint = document.createElement('span');
        lkHint.className = 'lk-hint';
        lkHint.textContent = '点选同屏对比';
        lkHead.appendChild(lkTitle);
        lkHead.appendChild(lkHint);
        lkBox.appendChild(lkHead);

        var lkSelf = document.createElement('p');
        lkSelf.className = 'lk-self';
        lkSelf.textContent = '本种：' + lk.selfEntry.keyTrait;
        lkBox.appendChild(lkSelf);

        for (var pi = 0; pi < lk.peers.length; pi += 1) {
          (function (peerEntry) {
            var peerSp = findSpecies(peerEntry.id);
            if (!peerSp) return;
            var row = document.createElement('button');
            row.type = 'button';
            row.className = 'lk-peer-row touchable';
            var av = document.createElement('div');
            av.className = 'lk-avatar';
            var avImg = document.createElement('img');
            avImg.className = 'lk-avatar-img';
            avImg.src = peerSp.thumb;
            avImg.alt = peerSp.zh_name;
            av.appendChild(avImg);

            var info = document.createElement('div');
            info.className = 'lk-peer-info';
            var nm = document.createElement('span');
            nm.className = 'lk-peer-name';
            nm.textContent = peerSp.zh_name + ' ';
            var nmsw = document.createElement('span');
            nmsw.className = 'lk-peer-sw';
            nmsw.textContent = '· ' + peerSp.sw_name;
            nm.appendChild(nmsw);
            var tr = document.createElement('span');
            tr.className = 'lk-peer-trait';
            tr.textContent = peerEntry.keyTrait;
            info.appendChild(nm);
            info.appendChild(tr);

            var cta = document.createElement('span');
            cta.className = 'lk-peer-cta';
            cta.textContent = '对比 ›';

            row.appendChild(av);
            row.appendChild(info);
            row.appendChild(cta);
            row.addEventListener('click', function () {
              openCompareModal(sp, lk.selfEntry, peerEntry);
            });
            lkBox.appendChild(row);
          })(lk.peers[pi]);
        }
        tabCard.appendChild(lkBox);
      }

      // 常见保护区（点击查同园动物） + 本地打卡状态
      if ((sp.parks && sp.parks.length > 0) || sightings.length > 0) {
        var foot = document.createElement('div');
        foot.className = 'story-foot';
        if (sp.parks && sp.parks.length > 0) {
          var pLbl = document.createElement('span');
          pLbl.className = 'foot-park-lbl';
          pLbl.textContent = '常见保护区（点击查同园动物）：';
          foot.appendChild(pLbl);
          var chips = document.createElement('div');
          chips.className = 'foot-park-chips';
          var maxParks = Math.min(sp.parks.length, 4);
          for (var pk = 0; pk < maxParks; pk += 1) {
            (function (parkFull) {
              var chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'foot-park-chip touchable';
              chip.textContent = shortPark(parkFull);
              chip.addEventListener('click', function () {
                close();
                w.SafariApp.switchTab('catalog');
                w.SafariCatalog.applyParkFilter(parkFull);
              });
              chips.appendChild(chip);
            })(sp.parks[pk]);
          }
          foot.appendChild(chips);
        }
        if (sightings.length > 0) {
          var dt = new Date(sightings[0].spotted_at);
          var fmt = String(dt.getMonth() + 1).padStart(2, '0') + '-' +
            String(dt.getDate()).padStart(2, '0') + ' ' +
            String(dt.getHours()).padStart(2, '0') + ':' +
            String(dt.getMinutes()).padStart(2, '0');
          var sEl = document.createElement('p');
          sEl.className = 'foot-sighting';
          sEl.textContent = '本地已记录 ' + sightings.length + ' 次目击（最新：' + sightings[0].park_tag + ' · ' + fmt + '）';
          foot.appendChild(sEl);
        }
        tabCard.appendChild(foot);
      }
    } else if (activeTab === 'behavior') {
      var bc = buildBehaviorCards(sp);
      var amber = document.createElement('div');
      amber.className = 'callout-box amber';
      var at = document.createElement('span');
      at.className = 'callout-title amber';
      at.textContent = bc.amberTitle;
      var ab = document.createElement('p');
      ab.className = 'callout-body';
      ab.textContent = bc.amberBody;
      amber.appendChild(at);
      amber.appendChild(ab);
      tabCard.appendChild(amber);

      var red = document.createElement('div');
      red.className = 'callout-box red';
      var rt = document.createElement('span');
      rt.className = 'callout-title red';
      rt.textContent = bc.redTitle;
      var rb = document.createElement('p');
      rb.className = 'callout-body';
      rb.textContent = bc.redBody;
      red.appendChild(rt);
      red.appendChild(rb);
      tabCard.appendChild(red);

      var tip = document.createElement('p');
      tip.className = 'safari-tip';
      var tipBold = document.createElement('strong');
      tipBold.className = 'safari-tip-bold';
      tipBold.textContent = '游猎安全提示：';
      tip.appendChild(tipBold);
      tip.appendChild(document.createTextNode('车内保持坐稳与安静，切勿呼喊或探出车窗，给野生动物留足通行空间并听从向导指挥。'));
      tabCard.appendChild(tip);
    } else {
      var sl = buildSlangVM(sp);
      var panel = document.createElement('div');
      panel.className = 'slang-panel';
      var sk = document.createElement('span');
      sk.className = 'slang-kicker';
      sk.textContent = sl.kicker;
      var stEl = document.createElement('span');
      stEl.className = 'slang-term';
      stEl.textContent = sl.term;
      var sd = document.createElement('p');
      sd.className = 'slang-desc';
      sd.textContent = sl.desc;
      panel.appendChild(sk);
      panel.appendChild(stEl);
      panel.appendChild(sd);
      tabCard.appendChild(panel);

      var pb = document.createElement('div');
      pb.className = 'phrase-block';
      var ph = document.createElement('p');
      ph.className = 'phrase-head';
      ph.textContent = '实用游猎短语：';
      pb.appendChild(ph);

      var lines = [
        '· Mnyama（动物，复数 Wanyama）',
        '· ' + (sp.sw_alt ? sp.sw_name + ' / ' + sp.sw_alt : sp.sw_name) + '（斯瓦希里语“' + sp.zh_name + '”，学会后向导会对你刮目相看）',
        '· Polepole / Simama hapa（慢一点 / 请停在这里，方便安静观察拍摄）',
      ];
      for (var li = 0; li < lines.length; li += 1) {
        var lp = document.createElement('p');
        lp.className = 'phrase-item';
        lp.textContent = lines[li];
        pb.appendChild(lp);
      }
      tabCard.appendChild(pb);
    }

    body.appendChild(tabCard);
    inner.appendChild(body);
    root.textContent = '';
    root.appendChild(inner);
  }

  function open(speciesId) {
    var target = findSpecies(speciesId);
    if (!target) return;
    currentSpecies = target;
    activeTab = 'story';

    if (!unsubAudio) {
      unsubAudio = w.SafariAudio.subscribe(updatePlayingButtons);
    }
    var root = document.getElementById('view-detail');
    if (root) {
      root.hidden = false;
      render();
      root.scrollTop = 0;
    }
    document.body.style.overflow = 'hidden';
  }

  function close() {
    w.SafariAudio.stop();
    w.SafariEnv.setCloseRetentionEnabled(false);
    currentSpecies = null;
    var root = document.getElementById('view-detail');
    if (root) {
      root.hidden = true;
      root.textContent = '';
    }
    document.body.style.overflow = '';
    w.SafariCatalog.render();
    if (w.SafariCheckin && w.SafariCheckin.isVisible()) {
      w.SafariCheckin.render();
    }
  }

  w.SafariDetail = {
    open: open,
    close: close,
  };
})(window);
