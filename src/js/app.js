/* App Bootstrap, Tab Router, Modal/Toast/Lightbox Helpers & Viewport Adaptation */
(function (w) {
  'use strict';

  var currentTab = 'catalog';
  var toastTimer = null;
  var activeModalCloseCb = null;

  function syncViewportHeight() {
    var h = w.innerHeight;
    if (w.visualViewport && typeof w.visualViewport.height === 'number') {
      h = Math.round(w.visualViewport.height);
    }
    if (h > 0) {
      document.documentElement.style.setProperty('--app-height', h + 'px');
    }
  }

  function hideToast() {
    var root = document.getElementById('toast-root');
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (root) root.textContent = '';
  }

  function showToast(msg) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    hideToast();
    var pill = document.createElement('div');
    pill.className = 'toast-pill';
    pill.textContent = msg;
    root.appendChild(pill);
    toastTimer = setTimeout(function () {
      root.textContent = '';
      toastTimer = null;
    }, 2200);
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (root) root.textContent = '';
    if (typeof activeModalCloseCb === 'function') {
      var cb = activeModalCloseCb;
      activeModalCloseCb = null;
      cb();
    }
  }

  function openSheet(opts) {
    hideToast();
    closeModal();
    var root = document.getElementById('modal-root');
    if (!root) return;
    activeModalCloseCb = opts.onClose || null;

    var wrap = document.createElement('div');
    wrap.className = 'sheet-root';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');

    var backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.addEventListener('click', closeModal);

    var panel = document.createElement('div');
    panel.className = 'sheet-panel';

    var head = document.createElement('div');
    head.className = 'sheet-head';
    var left = document.createElement('div');
    var titleEl = document.createElement('span');
    titleEl.className = 'sheet-title';
    titleEl.textContent = opts.title || '';
    left.appendChild(titleEl);
    if (opts.subtitle) {
      var subEl = document.createElement('span');
      subEl.className = 'sheet-sub';
      subEl.textContent = opts.subtitle;
      left.appendChild(subEl);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sheet-close touchable';
    closeBtn.setAttribute('aria-label', '关闭弹窗');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeModal);

    head.appendChild(left);
    head.appendChild(closeBtn);
    panel.appendChild(head);
    if (opts.content) {
      panel.appendChild(opts.content);
    }

    wrap.appendChild(backdrop);
    wrap.appendChild(panel);
    root.appendChild(wrap);
  }

  function confirmDialog(title, message, onConfirm) {
    closeModal();
    var root = document.getElementById('modal-root');
    if (!root) return;

    var wrap = document.createElement('div');
    wrap.className = 'sheet-root confirm-root';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');

    var backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.addEventListener('click', closeModal);

    var panel = document.createElement('div');
    panel.className = 'sheet-panel confirm-panel';

    var tEl = document.createElement('span');
    tEl.className = 'sheet-title';
    tEl.style.marginBottom = '8px';
    tEl.textContent = title;

    var mEl = document.createElement('p');
    mEl.className = 'confirm-msg';
    mEl.textContent = message;

    var actions = document.createElement('div');
    actions.className = 'share-actions';
    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-secondary touchable';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', closeModal);
    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn-terracotta touchable';
    okBtn.textContent = '确认删除';
    okBtn.addEventListener('click', function () {
      closeModal();
      if (typeof onConfirm === 'function') onConfirm();
    });
    actions.appendChild(cancelBtn);
    actions.appendChild(okBtn);

    panel.appendChild(tEl);
    panel.appendChild(mEl);
    panel.appendChild(actions);
    wrap.appendChild(backdrop);
    wrap.appendChild(panel);
    root.appendChild(wrap);
  }

  function openLightbox(url) {
    if (!url) return;
    closeModal();
    var root = document.getElementById('modal-root');
    if (!root) return;

    var box = document.createElement('div');
    box.className = 'lightbox-root';
    box.addEventListener('click', closeModal);

    var im = document.createElement('img');
    im.className = 'lightbox-img';
    im.src = url;
    im.alt = '实拍大图预览';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lightbox-close touchable';
    closeBtn.textContent = '关闭预览';
    closeBtn.addEventListener('click', closeModal);

    box.appendChild(im);
    box.appendChild(closeBtn);
    root.appendChild(box);
  }

  function openShareModal(opts) {
    var wrap = document.createElement('div');
    wrap.className = 'sheet-scroll';

    var box = document.createElement('div');
    box.className = 'share-preview-box';
    var img = document.createElement('img');
    img.className = 'share-preview-img';
    img.src = opts.dataUrl;
    img.alt = opts.title || '分享卡片';
    var hint = document.createElement('p');
    hint.className = 'share-hint';
    hint.textContent = '点击下方按钮一键带图发小红书笔记，或保存高清博物卡到相册。';
    box.appendChild(img);
    box.appendChild(hint);
    wrap.appendChild(box);

    var actions = document.createElement('div');
    actions.className = 'share-actions';

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-secondary touchable';
    saveBtn.textContent = '保存到相册';
    saveBtn.addEventListener('click', async function () {
      var res = await w.SafariEnv.saveImageToAlbum(opts.dataUrl);
      if (res.ok) {
        showToast('已保存到系统相册');
      } else {
        showToast(res.errMsg || '请长按图片保存');
      }
    });

    var noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'btn-terracotta touchable';
    noteBtn.textContent = '发笔记';
    noteBtn.addEventListener('click', async function () {
      var res = await w.SafariEnv.postNoteWithImage({
        title: opts.title,
        content: opts.content,
        imageDataUrl: opts.dataUrl,
      });
      if (res.ok) {
        showToast('已唤起小红书发布页');
      } else {
        showToast(res.errMsg || '请在小红书 App 内使用');
      }
    });

    actions.appendChild(saveBtn);
    actions.appendChild(noteBtn);
    wrap.appendChild(actions);

    openSheet({
      title: '分享 · ' + (opts.title || 'Safari 博物卡'),
      content: wrap,
    });
  }

  function switchTab(tab) {
    if (tab !== 'catalog' && tab !== 'checkin') return;
    currentTab = tab;
    w.SafariAudio.stop();

    var catView = document.getElementById('view-catalog');
    var chkView = document.getElementById('view-checkin');
    var catBtn = document.getElementById('nav-tab-catalog');
    var chkBtn = document.getElementById('nav-tab-checkin');

    if (tab === 'catalog') {
      if (catView) catView.hidden = false;
      if (chkView) chkView.hidden = true;
      if (catBtn) catBtn.classList.add('active');
      if (chkBtn) chkBtn.classList.remove('active');
      w.SafariCatalog.render();
    } else {
      if (catView) catView.hidden = true;
      if (chkView) chkView.hidden = false;
      if (catBtn) catBtn.classList.remove('active');
      if (chkBtn) chkBtn.classList.add('active');
      w.SafariCheckin.render();
    }
    w.scrollTo(0, 0);
  }

  async function boot() {
    var statusEl = document.getElementById('startup-status');
    var retryBtn = document.getElementById('retry-boot');
    if (retryBtn) retryBtn.hidden = true;

    try {
      if (!w.SAFARI_DATA || !Array.isArray(w.SAFARI_DATA.species)) {
        throw new Error('图鉴数据未就绪');
      }
      syncViewportHeight();
      await w.SafariEnv.syncHostSafeArea();
      await w.SafariStore.init();

      w.SafariCatalog.init();

      var tabBar = document.getElementById('bottom-tab-bar');
      if (tabBar) {
        tabBar.addEventListener('click', function (ev) {
          var target = ev.target;
          while (target && target !== tabBar) {
            if (target.hasAttribute && target.hasAttribute('data-nav')) {
              switchTab(target.getAttribute('data-nav'));
              return;
            }
            target = target.parentNode;
          }
        });
      }

      if (statusEl) {
        statusEl.hidden = true;
      }
    } catch (err) {
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = '图鉴加载失败，请点击重试或退出后重新打开。';
      }
      if (retryBtn) {
        retryBtn.hidden = false;
      }
    }
  }

  w.SafariApp = {
    showToast: showToast,
    openSheet: openSheet,
    closeModal: closeModal,
    confirmDialog: confirmDialog,
    openLightbox: openLightbox,
    openShareModal: openShareModal,
    switchTab: switchTab,
    getCurrentTab: function () { return currentTab; },
  };

  w.addEventListener('resize', syncViewportHeight);
  if (w.visualViewport && typeof w.visualViewport.addEventListener === 'function') {
    w.visualViewport.addEventListener('resize', syncViewportHeight);
  }

  var retryButton = document.getElementById('retry-boot');
  if (retryButton) {
    retryButton.addEventListener('click', boot);
  }

  boot();
})(window);
