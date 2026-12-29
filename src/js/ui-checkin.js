/* Check-in Passport View — Big Five Medallions (no Chinese labels), Stamp Album & Field-Journal Timeline */
(function (w) {
  'use strict';

  var STAMP_PAGE_SIZE = 24;
  var activeSubTab = 'album';
  var activePark = 'all';
  var stampDisplayCount = STAMP_PAGE_SIZE;

  var BOTANICAL_SVG_DATA_URI =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 160" fill="none" stroke="#DACEB2" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M180 155c-8-38-18-76-38-108"/><path d="M142 47c-26-8-52-5-78 4"/><path d="M142 47c22-14 48-18 70-12"/><path d="M72 52c14-14 34-22 60-24 24-2 46 3 66 13"/><path d="M98 46c8-8 18-13 30-15"/><path d="M150 41c12-6 26-8 40-5"/><path d="M26 14c12 18 28 30 48 34"/><path d="M44 26c6-9 14-14 24-16"/><path d="M162 155c6-18 14-32 24-44"/><path d="M174 155c10-14 20-26 32-34"/></svg>'
    );

  var POSTMARK_SHORT_MAP = {
    '恩戈罗恩戈罗': '恩戈罗',
    '奥卡万戈三角洲': '奥卡万戈',
    '马卡迪卡迪盐沼': '盐沼公园',
    '塞卢斯/尼雷尔': '尼雷尔',
    '伊丽莎白女王': '伊丽莎白',
    '默奇森瀑布': '默奇森',
    '基代坡山谷': '基代坡',
    '赫卢赫卢韦': '赫卢赫',
    '阿多大象公园': '阿多公园',
    '班韦乌卢湿地': '班韦乌卢',
    '马班巴沼泽': '马班巴',
    '卢旺达火山': '火山公园',
    '其他保护区 / 营地': '野外营地',
  };

  function postmarkParkLabel(full) {
    var s = shortPark(full);
    if (POSTMARK_SHORT_MAP[s]) return POSTMARK_SHORT_MAP[s];
    return s.length > 4 ? s.slice(0, 3) : s;
  }

  function shortPark(full) {
    return String(full || '').replace(/\s*\([^)]*\)/g, '').trim();
  }

  function bilingualPark(full) {
    return String(full || '').replace(/\s*\(([^)]*)\)/g, ' $1').replace(/\s+/g, ' ').trim();
  }

  function formatMonthDay(ts) {
    var d = new Date(ts);
    return String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }

  function dateKeyAndParts(ts) {
    var d = new Date(ts);
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    return {
      dateKey: d.getFullYear() + '-' + mm + '-' + dd,
      dateLabel: mm + '月' + dd + '日',
      timeHm: hh + ':' + mi,
    };
  }

  function isVisible() {
    var view = document.getElementById('view-checkin');
    return Boolean(view && !view.hidden);
  }

  function buildTimelineGroups(allRows, parkFilter) {
    var dayKeyMap = Object.create(null);
    var dayKeys = [];
    for (var i = 0; i < allRows.length; i += 1) {
      var dk = allRows[i].dateKey;
      if (!dayKeyMap[dk]) {
        dayKeyMap[dk] = true;
        dayKeys.push(dk);
      }
    }
    dayKeys.sort();
    var dayIndexMap = Object.create(null);
    for (var d = 0; d < dayKeys.length; d += 1) {
      dayIndexMap[dayKeys[d]] = d + 1;
    }

    var filtered = allRows.filter(function (row) {
      return parkFilter === 'all' || row.park_tag === parkFilter;
    });

    var groupOrder = [];
    var groupMap = Object.create(null);
    for (var j = 0; j < filtered.length; j += 1) {
      var r = filtered[j];
      if (!groupMap[r.dateKey]) {
        groupMap[r.dateKey] = [];
        groupOrder.push(r.dateKey);
      }
      groupMap[r.dateKey].push(r);
    }

    var groups = [];
    for (var g = 0; g < groupOrder.length; g += 1) {
      var key = groupOrder[g];
      var items = groupMap[key];
      var parkSet = Object.create(null);
      var parkDistinct = 0;
      for (var k = 0; k < items.length; k += 1) {
        if (!parkSet[items[k].park_tag]) {
          parkSet[items[k].park_tag] = true;
          parkDistinct += 1;
        }
      }
      var first = items[0];
      groups.push({
        dateKey: key,
        dayTitle: first.dateLabel + ' · 第 ' + (dayIndexMap[key] || 1) + ' 天',
        parkBanner: parkDistinct === 1 ? first.parkBilingual : (first.parkShort + '等 ' + parkDistinct + ' 处'),
        items: items,
      });
    }
    return groups;
  }

  function render() {
    var root = document.getElementById('view-checkin');
    if (!root) return;

    var speciesList = w.SAFARI_DATA.species;
    var speciesMap = Object.create(null);
    for (var i = 0; i < speciesList.length; i += 1) {
      speciesMap[speciesList[i].id] = speciesList[i];
    }

    var rawSightings = w.SafariStore.getSightings();
    var spottedMap = Object.create(null);
    var latestBySpecies = Object.create(null);
    var parkCounts = Object.create(null);
    var parkOrder = [];
    var allRows = [];

    for (var s = 0; s < rawSightings.length; s += 1) {
      var sg = rawSightings[s];
      spottedMap[sg.species_id] = true;
      if (!parkCounts[sg.park_tag]) {
        parkCounts[sg.park_tag] = 0;
        parkOrder.push(sg.park_tag);
      }
      parkCounts[sg.park_tag] += 1;

      var firstPhoto = (sg.local_photos && sg.local_photos.length > 0) ? sg.local_photos[0] : '';
      if (!latestBySpecies[sg.species_id]) {
        latestBySpecies[sg.species_id] = { latest: sg, count: 1, latestPhoto: firstPhoto };
      } else {
        latestBySpecies[sg.species_id].count += 1;
        if (!latestBySpecies[sg.species_id].latestPhoto && firstPhoto) {
          latestBySpecies[sg.species_id].latestPhoto = firstPhoto;
        }
      }

      var sp = speciesMap[sg.species_id];
      var parts = dateKeyAndParts(sg.spotted_at);
      allRows.push({
        sighting_id: sg.sighting_id,
        species_id: sg.species_id,
        species_zh: sp ? sp.zh_name : sg.species_id,
        species_sw: sp ? sp.sw_name : '',
        species_thumb: sp ? sp.thumb : '',
        species_tint: sp ? sp.card_tint : '#3D5A45',
        park_tag: sg.park_tag,
        parkShort: shortPark(sg.park_tag),
        parkBilingual: bilingualPark(sg.park_tag),
        note: sg.note || '',
        local_photos: sg.local_photos || [],
        coverImg: firstPhoto || (sp ? sp.thumb : ''),
        hasUserPhoto: Boolean(firstPhoto),
        dateKey: parts.dateKey,
        dateLabel: parts.dateLabel,
        timeHm: parts.timeHm,
      });
    }

    if (activePark !== 'all' && !parkCounts[activePark]) {
      activePark = 'all';
    }

    var uniqueCount = Object.keys(spottedMap).length;
    var container = document.createElement('div');
    container.className = 'checkin-container';

    // 顶部标题 + 集邮画册 / 时间线切换
    var headRow = document.createElement('div');
    headRow.className = 'checkin-head-row';
    var titles = document.createElement('div');
    titles.className = 'checkin-titles';
    var kicker = document.createElement('span');
    kicker.className = 'brand-kicker';
    kicker.textContent = 'Safari 博物志';
    var title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = '打卡记录';
    titles.appendChild(kicker);
    titles.appendChild(title);

    var swWrap = document.createElement('div');
    swWrap.className = 'tab-pill-switch';
    var albumBtn = document.createElement('button');
    albumBtn.type = 'button';
    albumBtn.className = 'switch-item touchable' + (activeSubTab === 'album' ? ' active' : '');
    albumBtn.textContent = '集邮画册';
    albumBtn.addEventListener('click', function () {
      activeSubTab = 'album';
      render();
    });
    var tlBtn = document.createElement('button');
    tlBtn.type = 'button';
    tlBtn.className = 'switch-item touchable' + (activeSubTab === 'timeline' ? ' active' : '');
    tlBtn.textContent = '时间线';
    tlBtn.addEventListener('click', function () {
      activeSubTab = 'timeline';
      render();
    });
    swWrap.appendChild(albumBtn);
    swWrap.appendChild(tlBtn);
    headRow.appendChild(titles);
    headRow.appendChild(swWrap);
    container.appendChild(headRow);

    // 深橄榄绿探险护照概览卡 + Big 5 铜版大徽章（无中文名）
    var hero = document.createElement('div');
    hero.className = 'passport-hero-card';
    var botImg = document.createElement('img');
    botImg.className = 'hero-botanical';
    botImg.src = BOTANICAL_SVG_DATA_URI;
    botImg.alt = '';
    hero.appendChild(botImg);

    var topRow = document.createElement('div');
    topRow.className = 'hero-top-row';
    var statWrap = document.createElement('div');
    statWrap.className = 'hero-stat-wrap';
    var hk = document.createElement('span');
    hk.className = 'hero-kicker';
    hk.textContent = '东非游猎集邮册';
    var hc = document.createElement('span');
    hc.className = 'hero-count';
    hc.textContent = uniqueCount + ' / ' + speciesList.length + ' 种已点亮';
    statWrap.appendChild(hk);
    statWrap.appendChild(hc);

    var sharePassBtn = document.createElement('button');
    sharePassBtn.type = 'button';
    sharePassBtn.className = 'hero-share-btn touchable';
    sharePassBtn.textContent = '分享护照';
    sharePassBtn.addEventListener('click', async function () {
      w.SafariApp.showToast('正在生成护照海报…');
      var spottedSpecies = [];
      for (var z = 0; z < speciesList.length; z += 1) {
        if (spottedMap[speciesList[z].id]) spottedSpecies.push(speciesList[z]);
      }
      var dataUrl = await w.SafariPoster.renderPassportCard(
        uniqueCount,
        speciesList.length,
        spottedMap,
        spottedSpecies
      );
      w.SafariApp.openShareModal({
        dataUrl: dataUrl,
        title: 'Safari 游猎集邮护照',
        content: '我在非洲 Safari 博物志已点亮 ' + uniqueCount + '/' + speciesList.length + ' 种野生动物！#非洲Safari #集邮打卡 #野生动物',
      });
    });

    topRow.appendChild(statWrap);
    topRow.appendChild(sharePassBtn);
    hero.appendChild(topRow);

    var medRow = document.createElement('div');
    medRow.className = 'big5-medallion-row';
    var b5Order = w.SAFARI_DATA.bigFiveOrder;
    for (var b = 0; b < b5Order.length; b += 1) {
      (function (sid) {
        var slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'medallion-slot touchable ' + (spottedMap[sid] ? 'lit' : 'unlit');
        var spInfo = speciesMap[sid];
        slot.setAttribute('aria-label', spInfo ? spInfo.zh_name : sid);
        var circle = document.createElement('div');
        circle.className = 'medallion-circle';
        var img = document.createElement('img');
        img.className = 'medallion-img';
        img.src = './critical/big5/' + sid + '.webp';
        img.alt = spInfo ? spInfo.zh_name : sid;
        circle.appendChild(img);
        slot.appendChild(circle);
        slot.addEventListener('click', function () {
          w.SafariDetail.open(sid);
        });
        medRow.appendChild(slot);
      })(b5Order[b]);
    }
    hero.appendChild(medRow);
    container.appendChild(hero);

    if (activeSubTab === 'album') {
      var stamps = speciesList.map(function (spItem) {
        var info = latestBySpecies[spItem.id];
        return {
          sp: spItem,
          spotted: Boolean(info),
          latestAt: info ? info.latest.spotted_at : 0,
          postmarkDate: info ? formatMonthDay(info.latest.spotted_at) : '',
          postmarkPark: info ? postmarkParkLabel(info.latest.park_tag) : '',
        };
      });
      stamps.sort(function (a, b) {
        if (a.spotted !== b.spotted) return a.spotted ? -1 : 1;
        if (a.spotted && b.spotted) return b.latestAt - a.latestAt;
        return Number(a.sp.no) - Number(b.sp.no);
      });

      var shownCount = Math.min(stampDisplayCount, stamps.length);
      var grid = document.createElement('div');
      grid.className = 'stamp-grid';

      for (var stIdx = 0; stIdx < shownCount; stIdx += 1) {
        (function (st) {
          var card = document.createElement('button');
          card.type = 'button';
          card.className = 'stamp-card touchable ' + (st.spotted ? 'unlocked' : 'locked');
          var frame = document.createElement('div');
          frame.className = 'stamp-art-frame' + (st.spotted ? '' : ' locked-frame');
          var im = document.createElement('img');
          im.className = 'stamp-art-img' + (st.spotted ? '' : ' locked-img');
          im.src = st.sp.thumb;
          im.alt = st.sp.zh_name;
          im.loading = 'lazy';
          frame.appendChild(im);

          if (st.spotted) {
            var seal = document.createElement('div');
            seal.className = 'postmark-seal';
            var inner = document.createElement('div');
            inner.className = 'postmark-inner';
            var pd = document.createElement('span');
            pd.className = 'pm-date';
            pd.textContent = st.postmarkDate;
            var pp = document.createElement('span');
            pp.className = 'pm-park';
            pp.textContent = st.postmarkPark;
            inner.appendChild(pd);
            inner.appendChild(pp);
            seal.appendChild(inner);
            frame.appendChild(seal);
          } else {
            var lk = document.createElement('span');
            lk.className = 'lock-seal';
            lk.textContent = '🔒';
            frame.appendChild(lk);
          }

          var cap = document.createElement('span');
          cap.className = 'stamp-caption' + (st.spotted ? '' : ' locked-caption');
          cap.textContent = st.spotted
            ? (st.sp.zh_name + ' · ' + st.sp.sw_name)
            : (st.sp.zh_name + ' · 待遇见');

          card.appendChild(frame);
          card.appendChild(cap);
          card.addEventListener('click', function () {
            w.SafariDetail.open(st.sp.id);
          });
          grid.appendChild(card);
        })(stamps[stIdx]);
      }
      container.appendChild(grid);

      if (shownCount < stamps.length) {
        var moreWrap = document.createElement('div');
        moreWrap.className = 'load-more-wrap';
        moreWrap.style.paddingLeft = '0';
        moreWrap.style.paddingRight = '0';
        var moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'load-more-btn touchable';
        moreBtn.textContent = '展开更多邮票（剩余 ' + (stamps.length - shownCount) + ' 枚）';
        moreBtn.addEventListener('click', function () {
          stampDisplayCount += STAMP_PAGE_SIZE;
          render();
        });
        moreWrap.appendChild(moreBtn);
        container.appendChild(moreWrap);
      }
    } else {
      var tlSec = document.createElement('div');
      tlSec.className = 'timeline-section';

      if (parkOrder.length > 1) {
        var pkScroll = document.createElement('div');
        pkScroll.className = 'park-filter-scroll';
        var chipList = [{ name: 'all', label: '全部保护区', count: allRows.length }];
        for (var p = 0; p < parkOrder.length; p += 1) {
          chipList.push({
            name: parkOrder[p],
            label: shortPark(parkOrder[p]),
            count: parkCounts[parkOrder[p]],
          });
        }
        for (var ci = 0; ci < chipList.length; ci += 1) {
          (function (ch) {
            var cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'park-chip touchable' + (activePark === ch.name ? ' active' : '');
            cBtn.textContent = ch.label + ' (' + ch.count + ')';
            cBtn.addEventListener('click', function () {
              activePark = ch.name;
              render();
            });
            pkScroll.appendChild(cBtn);
          })(chipList[ci]);
        }
        tlSec.appendChild(pkScroll);
      }

      var groups = buildTimelineGroups(allRows, activePark);
      if (groups.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'empty-box';
        empty.style.marginLeft = '0';
        empty.style.marginRight = '0';
        var et = document.createElement('p');
        et.className = 'empty-title';
        et.textContent = '暂无游猎目击记录';
        var es = document.createElement('p');
        es.className = 'empty-sub';
        es.textContent = '前往「图鉴」在物种详情页点击“+ 打卡目击”，即可生成你的游猎时间线与集邮画册';
        var goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'btn-primary touchable';
        goBtn.style.marginTop = '14px';
        goBtn.textContent = '前往图鉴打卡';
        goBtn.addEventListener('click', function () {
          w.SafariApp.switchTab('catalog');
        });
        empty.appendChild(et);
        empty.appendChild(es);
        empty.appendChild(goBtn);
        tlSec.appendChild(empty);
      } else {
        var rail = document.createElement('div');
        rail.className = 'timeline-rail-wrap';
        var line = document.createElement('div');
        line.className = 'timeline-rail-line';
        rail.appendChild(line);

        for (var gi = 0; gi < groups.length; gi += 1) {
          var grp = groups[gi];
          var gEl = document.createElement('div');
          gEl.className = 'tl-day-group';

          var gHead = document.createElement('div');
          gHead.className = 'tl-day-head';
          var dot = document.createElement('span');
          dot.className = 'tl-node-dot';
          var dTitle = document.createElement('span');
          dTitle.className = 'tl-day-title';
          dTitle.textContent = grp.dayTitle;
          var pPill = document.createElement('span');
          pPill.className = 'tl-park-pill';
          pPill.textContent = grp.parkBanner;
          gHead.appendChild(dot);
          gHead.appendChild(dTitle);
          gHead.appendChild(pPill);
          gEl.appendChild(gHead);

          var cardsWrap = document.createElement('div');
          cardsWrap.className = 'tl-day-cards';

          for (var ii = 0; ii < grp.items.length; ii += 1) {
            (function (item, isFeatured) {
              var card = document.createElement('div');
              card.className = isFeatured ? 'tl-featured-card' : 'tl-compact-card';

              var header = document.createElement('div');
              header.className = 'tl-card-head';
              var names = document.createElement('div');
              names.className = 'tl-names';
              var zEl = document.createElement('span');
              zEl.className = 'tl-zh' + (isFeatured ? ' feat' : '');
              zEl.textContent = item.species_zh;
              var swEl = document.createElement('span');
              swEl.className = 'tl-sw';
              swEl.textContent = item.species_sw;
              names.appendChild(zEl);
              names.appendChild(swEl);

              var right = document.createElement('div');
              right.className = 'tl-meta-right';
              var tm = document.createElement('span');
              tm.className = 'tl-time';
              tm.textContent = item.timeHm;
              var del = document.createElement('button');
              del.type = 'button';
              del.className = 'del-link touchable';
              del.textContent = '删除';
              del.addEventListener('click', function (ev) {
                ev.stopPropagation();
                w.SafariApp.confirmDialog('删除打卡记录', '确认删除这条本地目击记录吗？', async function () {
                  await w.SafariStore.deleteSighting(item.sighting_id);
                  render();
                  w.SafariCatalog.render();
                  w.SafariApp.showToast('已删除');
                });
              });
              right.appendChild(tm);
              right.appendChild(del);
              header.appendChild(names);
              header.appendChild(right);

              var noteEl = document.createElement('p');
              noteEl.className = 'tl-note' + (isFeatured ? '' : ' compact') + (item.note ? '' : ' muted');
              noteEl.textContent = item.note || ('记录于 ' + item.parkShort);

              if (isFeatured) {
                var media = document.createElement('div');
                media.className = 'ratio-16x9';
                media.style.backgroundColor = item.species_tint;
                var fImg = document.createElement('img');
                fImg.src = item.coverImg;
                fImg.alt = item.species_zh;
                if (item.hasUserPhoto) {
                  fImg.addEventListener('click', function (ev) {
                    ev.stopPropagation();
                    w.SafariApp.openLightbox(item.coverImg);
                  });
                }
                media.appendChild(fImg);
                var stTag = document.createElement('span');
                stTag.className = 'tl-feat-stamp';
                stTag.textContent = item.parkShort + '印记';
                media.appendChild(stTag);
                card.appendChild(media);

                var fb = document.createElement('div');
                fb.className = 'tl-feat-body';
                fb.appendChild(header);
                fb.appendChild(noteEl);
                if (item.local_photos.length > 1) {
                  fb.appendChild(buildPhotoStrip(item.local_photos));
                }
                card.appendChild(fb);
              } else {
                var cm = document.createElement('div');
                cm.className = 'tl-compact-main';
                var th = document.createElement('div');
                th.className = 'tl-compact-thumb';
                var tImg = document.createElement('img');
                tImg.className = 'tl-compact-img';
                tImg.src = item.coverImg;
                tImg.alt = item.species_zh;
                th.appendChild(tImg);
                var ci2 = document.createElement('div');
                ci2.className = 'tl-compact-info';
                ci2.appendChild(header);
                ci2.appendChild(noteEl);
                cm.appendChild(th);
                cm.appendChild(ci2);
                card.appendChild(cm);
                if (item.local_photos.length > 0) {
                  card.appendChild(buildPhotoStrip(item.local_photos));
                }
              }

              card.addEventListener('click', function () {
                w.SafariDetail.open(item.species_id);
              });
              cardsWrap.appendChild(card);
            })(grp.items[ii], gi === 0 && ii === 0 && Boolean(grp.items[ii].coverImg));
          }

          gEl.appendChild(cardsWrap);
          rail.appendChild(gEl);
        }
        tlSec.appendChild(rail);
      }
      container.appendChild(tlSec);
    }

    root.textContent = '';
    root.appendChild(container);
  }

  function buildPhotoStrip(photos) {
    var row = document.createElement('div');
    row.className = 'log-photos';
    for (var i = 0; i < photos.length; i += 1) {
      (function (url) {
        var im = document.createElement('img');
        im.className = 'log-photo-img';
        im.src = url;
        im.alt = '实拍照片';
        im.addEventListener('click', function (ev) {
          ev.stopPropagation();
          w.SafariApp.openLightbox(url);
        });
        row.appendChild(im);
      })(photos[i]);
    }
    return row;
  }

  w.SafariCheckin = {
    render: render,
    isVisible: isVisible,
  };
})(window);
