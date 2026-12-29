/* Catalog View — Search, Collection Pills, Taxonomy Tabs, 52-Park Sheet, Paginated Grid */
(function (w) {
  'use strict';

  var PAGE_SIZE = 20;
  var state = {
    keyword: '',
    activeCollection: 'all',
    activeTaxonomy: 'all',
    activePark: 'all',
    displayCount: PAGE_SIZE,
    filtered: [],
  };
  var searchTimer = null;
  var bound = false;

  function matchesTaxonomy(group, filter) {
    if (filter === 'all') return true;
    if (filter === 'mammal') return String(group).indexOf('mammal_') === 0;
    return group === filter;
  }

  function shortPark(full) {
    return String(full || '').replace(/\s*\([^)]*\)/g, '').trim();
  }

  function computeFiltered() {
    var data = w.SAFARI_DATA;
    var kw = state.keyword.trim().toLowerCase();
    var col = state.activeCollection;
    var tax = state.activeTaxonomy;
    var park = state.activePark;
    var list = [];

    for (var i = 0; i < data.species.length; i += 1) {
      var sp = data.species[i];
      if (park !== 'all' && sp.parks.indexOf(park) === -1) continue;
      if (col !== 'all' && sp.collections.indexOf(col) === -1) continue;
      if (!matchesTaxonomy(sp.taxonomy_group, tax)) continue;
      if (kw && sp._q.indexOf(kw) === -1) continue;
      list.push(sp);
    }
    state.filtered = list;
  }

  function syncControlStates() {
    var clearBtn = document.getElementById('catalog-search-clear');
    if (clearBtn) clearBtn.hidden = !state.keyword;

    var parkTrigger = document.getElementById('park-trigger');
    var parkText = document.getElementById('park-trigger-text');
    if (parkTrigger && parkText) {
      if (state.activePark === 'all') {
        parkTrigger.classList.remove('active');
        parkText.textContent = '按保护区 ▾';
      } else {
        parkTrigger.classList.add('active');
        parkText.textContent = shortPark(state.activePark) + ' ▾';
      }
    }

    var activeParkBar = document.getElementById('active-park-bar');
    var activeParkText = document.getElementById('active-park-text');
    if (activeParkBar && activeParkText) {
      if (state.activePark === 'all') {
        activeParkBar.hidden = true;
      } else {
        activeParkBar.hidden = false;
        activeParkText.textContent = state.activePark + ' · 本园可观测 ' + state.filtered.length + ' 种';
      }
    }

    var colBtns = document.querySelectorAll('#collection-pills .filter-pill');
    for (var i = 0; i < colBtns.length; i += 1) {
      var isColActive = colBtns[i].getAttribute('data-collection') === state.activeCollection;
      colBtns[i].classList.toggle('active', isColActive);
    }

    var taxBtns = document.querySelectorAll('#taxonomy-tabs .tax-tab');
    for (var j = 0; j < taxBtns.length; j += 1) {
      var isTaxActive = taxBtns[j].getAttribute('data-taxonomy') === state.activeTaxonomy;
      taxBtns[j].classList.toggle('active', isTaxActive);
    }
  }

  function createSpeciesCard(sp, isSpotted) {
    var meta = w.SAFARI_DATA.iucnMeta[sp.iucn_code] || { color: '#60C659', textColor: '#FFFFFF' };
    var card = document.createElement('article');
    card.className = 'species-card touchable';
    card.setAttribute('data-species-id', sp.id);
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    var media = document.createElement('div');
    media.className = 'ratio-16x9';
    media.style.backgroundColor = sp.card_tint || '#3D5A45';

    var img = document.createElement('img');
    img.src = sp.thumb;
    img.alt = sp.zh_name;
    img.loading = 'lazy';
    img.addEventListener('error', function () {
      img.style.display = 'none';
      var fb = document.createElement('div');
      fb.className = 'card-specimen-fallback';
      var noEl = document.createElement('span');
      noEl.className = 'card-specimen-no';
      noEl.textContent = 'NO.' + sp.no;
      var emEl = document.createElement('span');
      emEl.className = 'card-specimen-emblem';
      emEl.textContent = sp.emblem || '🐾';
      fb.appendChild(noEl);
      fb.appendChild(emEl);
      media.appendChild(fb);
    });
    media.appendChild(img);

    var iucn = document.createElement('span');
    iucn.className = 'card-iucn';
    iucn.style.backgroundColor = meta.color;
    iucn.style.color = meta.textColor;
    iucn.textContent = sp.iucn_code;
    media.appendChild(iucn);

    if (isSpotted) {
      var spotted = document.createElement('span');
      spotted.className = 'card-spotted-pill';
      spotted.textContent = '已目击';
      media.appendChild(spotted);
    }

    var body = document.createElement('div');
    body.className = 'card-body';
    var zh = document.createElement('span');
    zh.className = 'card-zh';
    zh.textContent = sp.zh_name;
    var sub = document.createElement('span');
    sub.className = 'card-sub';
    sub.textContent = sp.sw_name + ' · ' + sp.en_name;
    body.appendChild(zh);
    body.appendChild(sub);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function render() {
    computeFiltered();
    syncControlStates();

    var grid = document.getElementById('catalog-grid');
    var empty = document.getElementById('catalog-empty');
    var moreWrap = document.getElementById('catalog-more-wrap');
    var moreBtn = document.getElementById('catalog-load-more');
    var countBar = document.getElementById('catalog-count-bar');
    if (!grid) return;

    var spottedMap = w.SafariStore.getSpottedIdMap();
    var total = state.filtered.length;
    var shown = Math.min(state.displayCount, total);

    if (countBar) {
      countBar.hidden = false;
      var spottedCount = Object.keys(spottedMap).length;
      countBar.textContent = '当前展示 ' + shown + ' / ' + total + ' 种 · 已目击 ' + spottedCount + ' / ' + w.SAFARI_DATA.species.length + ' 种';
    }

    if (total === 0) {
      grid.textContent = '';
      if (empty) empty.hidden = false;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    if (empty) empty.hidden = true;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < shown; i += 1) {
      var sp = state.filtered[i];
      frag.appendChild(createSpeciesCard(sp, Boolean(spottedMap[sp.id])));
    }
    grid.textContent = '';
    grid.appendChild(frag);

    if (moreWrap && moreBtn) {
      if (shown < total) {
        moreWrap.hidden = false;
        moreBtn.textContent = '加载更多（剩余 ' + (total - shown) + ' 种）';
      } else {
        moreWrap.hidden = true;
      }
    }
  }

  function buildParkGroupList(parks) {
    var wrap = document.createElement('div');
    for (var i = 0; i < parks.length; i += 1) {
      var pk = parks[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'park-item touchable' + (state.activePark === pk.full ? ' active' : '');
      btn.setAttribute('data-park', pk.full);

      var left = document.createElement('div');
      left.className = 'pi-left';
      var nameEl = document.createElement('span');
      nameEl.className = 'pi-name';
      nameEl.textContent = pk.zh + ' ';
      if (pk.en) {
        var enSpan = document.createElement('span');
        enSpan.className = 'pi-en';
        enSpan.textContent = pk.en;
        nameEl.appendChild(enSpan);
      }
      left.appendChild(nameEl);
      if (pk.highlight) {
        var hl = document.createElement('span');
        hl.className = 'pi-hl';
        hl.textContent = pk.highlight;
        left.appendChild(hl);
      }

      var pill = document.createElement('span');
      pill.className = 'park-count-pill';
      pill.textContent = pk.count + ' 种';

      btn.appendChild(left);
      btn.appendChild(pill);
      wrap.appendChild(btn);
    }
    return wrap;
  }

  function openParkSheet() {
    var body = document.createElement('div');
    body.className = 'sheet-scroll';

    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'park-all-btn touchable' + (state.activePark === 'all' ? ' active' : '');
    allBtn.setAttribute('data-park', 'all');
    var allLbl = document.createElement('span');
    allLbl.textContent = '全部保护区';
    var allCnt = document.createElement('span');
    allCnt.className = 'park-count-pill';
    allCnt.textContent = w.SAFARI_DATA.species.length + ' 种';
    allBtn.appendChild(allLbl);
    allBtn.appendChild(allCnt);
    body.appendChild(allBtn);

    var eastLbl = document.createElement('span');
    eastLbl.className = 'park-group-lbl';
    eastLbl.textContent = '东非经典路线（肯尼亚 · 坦桑尼亚 · 乌干达）';
    body.appendChild(eastLbl);
    body.appendChild(buildParkGroupList(w.SAFARI_DATA.eastParks));

    var southLbl = document.createElement('span');
    southLbl.className = 'park-group-lbl';
    southLbl.textContent = '南部非洲与其他名园';
    body.appendChild(southLbl);
    body.appendChild(buildParkGroupList(w.SAFARI_DATA.southParks));

    body.addEventListener('click', function (ev) {
      var target = ev.target;
      while (target && target !== body) {
        if (target.hasAttribute && target.hasAttribute('data-park')) {
          state.activePark = target.getAttribute('data-park');
          state.displayCount = PAGE_SIZE;
          w.SafariApp.closeModal();
          render();
          return;
        }
        target = target.parentNode;
      }
    });

    w.SafariApp.openSheet({
      title: '下一站去哪 · 按保护区查动物',
      subtitle: '选择国家公园，快速锁定该园核心必看物种',
      content: body,
    });
  }

  function applyParkFilter(parkFull) {
    state.keyword = '';
    var input = document.getElementById('catalog-search');
    if (input) input.value = '';
    state.activeCollection = 'all';
    state.activeTaxonomy = 'all';
    state.activePark = parkFull || 'all';
    state.displayCount = PAGE_SIZE;
    render();
    w.scrollTo(0, 0);
  }

  function bindEvents() {
    if (bound) return;
    bound = true;

    var searchInput = document.getElementById('catalog-search');
    var clearBtn = document.getElementById('catalog-search-clear');
    var parkTrigger = document.getElementById('park-trigger');
    var parkReset = document.getElementById('active-park-reset');
    var colWrap = document.getElementById('collection-pills');
    var taxWrap = document.getElementById('taxonomy-tabs');
    var grid = document.getElementById('catalog-grid');
    var moreBtn = document.getElementById('catalog-load-more');

    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var val = searchInput.value;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.keyword = val;
          state.displayCount = PAGE_SIZE;
          render();
        }, 150);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (searchTimer) clearTimeout(searchTimer);
        state.keyword = '';
        if (searchInput) searchInput.value = '';
        state.displayCount = PAGE_SIZE;
        render();
      });
    }

    if (parkTrigger) {
      parkTrigger.addEventListener('click', openParkSheet);
    }

    if (parkReset) {
      parkReset.addEventListener('click', function () {
        state.activePark = 'all';
        state.displayCount = PAGE_SIZE;
        render();
      });
    }

    if (colWrap) {
      colWrap.addEventListener('click', function (ev) {
        var target = ev.target;
        while (target && target !== colWrap) {
          if (target.hasAttribute && target.hasAttribute('data-collection')) {
            state.activeCollection = target.getAttribute('data-collection');
            state.displayCount = PAGE_SIZE;
            render();
            return;
          }
          target = target.parentNode;
        }
      });
    }

    if (taxWrap) {
      taxWrap.addEventListener('click', function (ev) {
        var target = ev.target;
        while (target && target !== taxWrap) {
          if (target.hasAttribute && target.hasAttribute('data-taxonomy')) {
            state.activeTaxonomy = target.getAttribute('data-taxonomy');
            state.displayCount = PAGE_SIZE;
            render();
            return;
          }
          target = target.parentNode;
        }
      });
    }

    if (grid) {
      grid.addEventListener('click', function (ev) {
        var target = ev.target;
        while (target && target !== grid) {
          if (target.hasAttribute && target.hasAttribute('data-species-id')) {
            var sid = target.getAttribute('data-species-id');
            w.SafariDetail.open(sid);
            return;
          }
          target = target.parentNode;
        }
      });
    }

    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        state.displayCount += PAGE_SIZE;
        render();
      });
    }
  }

  function init() {
    bindEvents();
    render();
  }

  w.SafariCatalog = {
    init: init,
    render: render,
    applyParkFilter: applyParkFilter,
  };
})(window);
