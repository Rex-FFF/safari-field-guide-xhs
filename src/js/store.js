/* Local Sighting Store — strictly uses window.xhs.miniTool Storage/FS via SafariEnv */
(function (w) {
  'use strict';

  var STORAGE_KEY_SIGHTINGS = 'safari_user_sightings_v1';
  var sightings = [];
  var initialized = false;

  function sortDesc(list) {
    return list.slice().sort(function (a, b) {
      return (b.spotted_at || 0) - (a.spotted_at || 0);
    });
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    var loaded = await w.SafariEnv.getStorage(STORAGE_KEY_SIGHTINGS);
    if (loaded && loaded.ok && Array.isArray(loaded.data)) {
      sightings = sortDesc(loaded.data);
    }
  }

  function getSightings() {
    return sightings.slice();
  }

  function getSightingsBySpecies(speciesId) {
    return sightings.filter(function (s) {
      return s.species_id === speciesId;
    });
  }

  function getSpottedIdMap() {
    var map = Object.create(null);
    for (var i = 0; i < sightings.length; i += 1) {
      map[sightings[i].species_id] = true;
    }
    return map;
  }

  function readFileAsCompressedJpeg(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var urlApi = w.URL || w.webkitURL;
      if (!urlApi || typeof urlApi.createObjectURL !== 'function') {
        reject(new Error('No ObjectURL support'));
        return;
      }
      var objUrl = urlApi.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var width = img.naturalWidth || img.width;
          var height = img.naturalHeight || img.height;
          var scale = 1;
          if (width > maxSide || height > maxSide) {
            scale = Math.min(maxSide / width, maxSide / height);
          }
          var targetW = Math.max(1, Math.round(width * scale));
          var targetH = Math.max(1, Math.round(height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, targetW, targetH);
          var dataUrl = canvas.toDataURL('image/jpeg', quality);
          canvas.width = 0;
          canvas.height = 0;
          urlApi.revokeObjectURL(objUrl);
          resolve(dataUrl);
        } catch (err) {
          urlApi.revokeObjectURL(objUrl);
          reject(err);
        }
      };
      img.onerror = function () {
        urlApi.revokeObjectURL(objUrl);
        reject(new Error('Image decode failed'));
      };
      img.src = objUrl;
    });
  }

  async function addSighting(payload) {
    var now = Date.now();
    var id = 'sg_' + now + '_' + Math.floor(Math.random() * 1000);
    var rawPhotos = Array.isArray(payload.tempPhotos) ? payload.tempPhotos.slice(0, 3) : [];
    var storedPhotos = [];
    var persistedPhotos = false;

    for (var i = 0; i < rawPhotos.length; i += 1) {
      var dataUrl = rawPhotos[i];
      var fileName = id + '_' + i + '.jpg';
      var writeRes = await w.SafariEnv.writePhotoDataUrl(fileName, dataUrl);
      if (writeRes.ok && writeRes.filePath) {
        storedPhotos.push(writeRes.filePath);
        persistedPhotos = true;
      } else {
        storedPhotos.push(dataUrl);
      }
    }

    var record = {
      sighting_id: id,
      species_id: payload.species_id,
      spotted_at: now,
      park_tag: payload.park_tag || '马赛马拉 (Masai Mara)',
      note: String(payload.note || '').trim().slice(0, 200),
      local_photos: storedPhotos,
      is_private_only: true,
    };

    sightings.unshift(record);
    // For persistent XHS storage (1MB/key limit), persist only file handles; keep data URLs in memory only if FS unavailable.
    var storableList = sightings.map(function (item) {
      var safePhotos = [];
      for (var p = 0; p < (item.local_photos || []).length; p += 1) {
        var ph = item.local_photos[p];
        if (typeof ph === 'string' && ph.indexOf('data:') !== 0) {
          safePhotos.push(ph);
        }
      }
      return {
        sighting_id: item.sighting_id,
        species_id: item.species_id,
        spotted_at: item.spotted_at,
        park_tag: item.park_tag,
        note: item.note,
        local_photos: safePhotos,
        is_private_only: true,
      };
    });

    var persisted = await w.SafariEnv.setStorage(STORAGE_KEY_SIGHTINGS, storableList);
    return {
      record: record,
      persisted: persisted,
      persistedPhotos: persistedPhotos || rawPhotos.length === 0,
    };
  }

  async function deleteSighting(sightingId) {
    var target = null;
    var next = [];
    for (var i = 0; i < sightings.length; i += 1) {
      if (sightings[i].sighting_id === sightingId) {
        target = sightings[i];
      } else {
        next.push(sightings[i]);
      }
    }
    sightings = next;
    if (target && Array.isArray(target.local_photos)) {
      for (var j = 0; j < target.local_photos.length; j += 1) {
        await w.SafariEnv.unlinkPhotoFile(target.local_photos[j]);
      }
    }
    var storableList = sightings.map(function (item) {
      var safePhotos = [];
      for (var p = 0; p < (item.local_photos || []).length; p += 1) {
        var ph = item.local_photos[p];
        if (typeof ph === 'string' && ph.indexOf('data:') !== 0) {
          safePhotos.push(ph);
        }
      }
      return {
        sighting_id: item.sighting_id,
        species_id: item.species_id,
        spotted_at: item.spotted_at,
        park_tag: item.park_tag,
        note: item.note,
        local_photos: safePhotos,
        is_private_only: true,
      };
    });
    await w.SafariEnv.setStorage(STORAGE_KEY_SIGHTINGS, storableList);
  }

  w.SafariStore = {
    init: init,
    getSightings: getSightings,
    getSightingsBySpecies: getSightingsBySpecies,
    getSpottedIdMap: getSpottedIdMap,
    readFileAsCompressedJpeg: readFileAsCompressedJpeg,
    addSighting: addSighting,
    deleteSighting: deleteSighting,
  };
})(window);
