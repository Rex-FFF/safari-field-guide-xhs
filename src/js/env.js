/* XHS MiniTool Bridge Adapter — strictly aligned with references/js-api.md local baseline */
(function (w) {
  'use strict';

  var STORAGE_MIN_CLIENT_VERSION = 9460;
  var FS_MIN_CLIENT_VERSION = 9490;
  var RETENTION_MIN_CLIENT_VERSION = 9533;
  var cachedBuildVersion = 0;
  var cachedUserDataPath = '';

  function getMiniTool() {
    return (w.xhs && w.xhs.miniTool) ? w.xhs.miniTool : null;
  }

  function getClientVersion(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }

  function isClientVersionAtLeast(buildVersion, minClientVersion) {
    return getClientVersion(buildVersion) >= minClientVersion;
  }

  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }

  function readUserDataPath(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return (env && typeof env.userDataPath === 'string') ? env.userDataPath : '';
  }

  async function getLaunchOptions() {
    if (w.xhs && w.xhs.launchOptions) {
      return w.xhs.launchOptions;
    }
    var mt = getMiniTool();
    if (!mt || typeof mt.getLaunchOptions !== 'function') {
      return null;
    }
    try {
      return await mt.getLaunchOptions();
    } catch (err) {
      return null;
    }
  }

  async function getBuildVersion() {
    if (cachedBuildVersion) return cachedBuildVersion;
    var lo = await getLaunchOptions();
    cachedBuildVersion = readBuildVersion(lo);
    if (!cachedUserDataPath) cachedUserDataPath = readUserDataPath(lo);
    return cachedBuildVersion;
  }

  async function getUserDataPath() {
    if (cachedUserDataPath) return cachedUserDataPath;
    var lo = await getLaunchOptions();
    cachedUserDataPath = readUserDataPath(lo);
    return cachedUserDataPath;
  }

  async function canUseStorage() {
    var ver = await getBuildVersion();
    var mt = getMiniTool();
    return Boolean(
      isClientVersionAtLeast(ver, STORAGE_MIN_CLIENT_VERSION) &&
      mt &&
      typeof mt.setStorage === 'function' &&
      typeof mt.getStorage === 'function'
    );
  }

  async function setStorage(key, value) {
    var serialized;
    try {
      serialized = JSON.stringify(value);
    } catch (err) {
      return false;
    }
    if (typeof serialized !== 'string') return false;
    if (!(await canUseStorage())) return false;
    try {
      var res = await getMiniTool().setStorage({ key: key, data: serialized });
      return Boolean(res && res.errMsg === 'setStorage:ok');
    } catch (err) {
      return false;
    }
  }

  async function getStorage(key) {
    if (!(await canUseStorage())) return { ok: false, data: null };
    try {
      var res = await getMiniTool().getStorage({ key: key });
      if (!res || res.data === null || res.data === undefined || res.data === '') {
        return { ok: true, data: null };
      }
      return { ok: true, data: JSON.parse(res.data) };
    } catch (err) {
      return { ok: false, data: null };
    }
  }

  async function canUseFileSystem() {
    var ver = await getBuildVersion();
    var mt = getMiniTool();
    var usr = await getUserDataPath();
    return Boolean(
      isClientVersionAtLeast(ver, FS_MIN_CLIENT_VERSION) &&
      usr &&
      mt &&
      typeof mt.writeFile === 'function' &&
      typeof mt.unlink === 'function'
    );
  }

  async function writePhotoDataUrl(fileName, dataUrl) {
    if (!(await canUseFileSystem())) {
      return { ok: false, filePath: '' };
    }
    var mt = getMiniTool();
    var usr = await getUserDataPath();
    var commaIdx = dataUrl.indexOf(',');
    var b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    var dirPath = usr + '/safari_photos';
    var filePath = dirPath + '/' + fileName;

    try {
      if (typeof mt.mkdir === 'function') {
        try {
          await mt.mkdir({ dirPath: dirPath, recursive: true });
        } catch (mkdirErr) {
          /* directory may already exist */
        }
      }
      var chunkMax = 256 * 1024;
      if (typeof mt.getFileStorageInfo === 'function') {
        try {
          var info = await mt.getFileStorageInfo();
          if (info && info.writeChunkMaxBytes > 0) {
            chunkMax = Math.floor(info.writeChunkMaxBytes / 4) * 4;
          }
        } catch (infoErr) {
          /* fallback conservative chunk size */
        }
      }
      if (b64.length <= chunkMax || typeof mt.appendFile !== 'function') {
        await mt.writeFile({ filePath: filePath, data: b64, encoding: 'base64' });
      } else {
        var offset = 0;
        var firstChunk = b64.slice(offset, offset + chunkMax);
        await mt.writeFile({ filePath: filePath, data: firstChunk, encoding: 'base64' });
        offset += chunkMax;
        while (offset < b64.length) {
          var part = b64.slice(offset, offset + chunkMax);
          await mt.appendFile({ filePath: filePath, data: part, encoding: 'base64' });
          offset += chunkMax;
        }
      }
      return { ok: true, filePath: filePath };
    } catch (err) {
      return { ok: false, filePath: '' };
    }
  }

  async function unlinkPhotoFile(filePath) {
    if (!filePath || filePath.indexOf('blob:') === 0 || filePath.indexOf('data:') === 0) {
      return;
    }
    if (!(await canUseFileSystem())) return;
    try {
      await getMiniTool().unlink({ filePath: filePath });
    } catch (err) {
      /* ignore missing file */
    }
  }

  async function writeTempFileFromDataUrl(dataUrl) {
    var mt = getMiniTool();
    if (!mt || typeof mt.writeTempFile !== 'function') {
      return { ok: false, filePath: '' };
    }
    try {
      var res = await mt.writeTempFile({ data: dataUrl });
      if (res && res.filePath) {
        return { ok: true, filePath: res.filePath };
      }
      return { ok: false, filePath: '' };
    } catch (err) {
      return { ok: false, filePath: '' };
    }
  }

  async function saveImageToAlbum(dataUrl) {
    var mt = getMiniTool();
    if (!mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      return { ok: false, unavailable: true, errMsg: '当前环境不支持直接保存到相册，可长按图片保存' };
    }
    try {
      var target = dataUrl;
      var tmp = await writeTempFileFromDataUrl(dataUrl);
      if (tmp.ok && tmp.filePath) {
        target = tmp.filePath;
      }
      var res = await mt.saveImageToPhotosAlbum({ filePath: target });
      return { ok: Boolean(res && res.errMsg === 'saveImageToPhotosAlbum:ok'), errMsg: '' };
    } catch (err) {
      return { ok: false, unavailable: false, errMsg: (err && err.errMsg) ? err.errMsg : '保存失败' };
    }
  }

  async function postNoteWithImage(opts) {
    var mt = getMiniTool();
    if (!mt || typeof mt.postNote !== 'function') {
      return { ok: false, unavailable: true, errMsg: '请在小红书 App 内打开以一键发笔记' };
    }
    try {
      var mediaUrl = opts.imageDataUrl;
      var tmp = await writeTempFileFromDataUrl(opts.imageDataUrl);
      if (tmp.ok && tmp.filePath) {
        mediaUrl = tmp.filePath;
      }
      var title = String(opts.title || '').slice(0, 20);
      var content = String(opts.content || '').slice(0, 1000);
      var res = await mt.postNote({
        title: title,
        content: content,
        pageType: 'photo_publish',
        mediaInfo: {
          image_resources: [{ url: mediaUrl }],
        },
      });
      return { ok: Boolean(res && res.errMsg === 'postNote:ok'), errMsg: '' };
    } catch (err) {
      return { ok: false, unavailable: false, errMsg: (err && err.errMsg) ? err.errMsg : '唤起发布页失败' };
    }
  }

  async function setCloseRetentionEnabled(enabled) {
    var ver = await getBuildVersion();
    var mt = getMiniTool();
    if (
      !isClientVersionAtLeast(ver, RETENTION_MIN_CLIENT_VERSION) ||
      !mt ||
      typeof mt.setCloseRetentionEnabled !== 'function'
    ) {
      return false;
    }
    try {
      await mt.setCloseRetentionEnabled({ enabled: Boolean(enabled) });
      return true;
    } catch (err) {
      return false;
    }
  }

  async function syncHostSafeArea() {
    var mt = getMiniTool();
    if (!mt || typeof mt.getWindowInfo !== 'function') return;
    try {
      var info = await mt.getWindowInfo();
      var top = 0;
      if (info && info.safeArea && typeof info.safeArea.top === 'number') {
        top = info.safeArea.top;
      } else if (info && typeof info.statusBarHeight === 'number') {
        top = info.statusBarHeight;
      }
      if (top > 0) {
        document.documentElement.style.setProperty('--xhs-safe-top', Math.round(top) + 'px');
      }
    } catch (err) {
      /* rely on CSS safe-area fallback */
    }
  }

  w.SafariEnv = {
    getClientVersion: getClientVersion,
    isClientVersionAtLeast: isClientVersionAtLeast,
    getBuildVersion: getBuildVersion,
    canUseStorage: canUseStorage,
    setStorage: setStorage,
    getStorage: getStorage,
    canUseFileSystem: canUseFileSystem,
    writePhotoDataUrl: writePhotoDataUrl,
    unlinkPhotoFile: unlinkPhotoFile,
    saveImageToAlbum: saveImageToAlbum,
    postNoteWithImage: postNoteWithImage,
    setCloseRetentionEnabled: setCloseRetentionEnabled,
    syncHostSafeArea: syncHostSafeArea,
  };
})(window);
