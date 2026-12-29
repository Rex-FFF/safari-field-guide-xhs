/* Singleton Offline MP3 Audio Player */
(function (w) {
  'use strict';

  var audioEl = null;
  var currentKey = null;
  var listeners = [];

  function ensureAudio() {
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = 'none';
      audioEl.addEventListener('ended', function () {
        stop();
      });
      audioEl.addEventListener('error', function () {
        var failedKey = currentKey;
        stop();
        if (failedKey && typeof w.SafariAudio.onError === 'function') {
          w.SafariAudio.onError(failedKey);
        }
      });
    }
    return audioEl;
  }

  function notify() {
    for (var i = 0; i < listeners.length; i += 1) {
      try {
        listeners[i](currentKey);
      } catch (err) {
        /* ignore subscriber error */
      }
    }
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      var idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  }

  function stop() {
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch (err) {
        /* ignore */
      }
    }
    if (currentKey !== null) {
      currentKey = null;
      notify();
    }
  }

  function play(key, src, onFallback) {
    if (!src) {
      if (typeof onFallback === 'function') onFallback();
      return;
    }
    if (currentKey === key) {
      stop();
      return;
    }
    stop();
    var el = ensureAudio();
    currentKey = key;
    notify();
    el.src = src;
    var playPromise;
    try {
      playPromise = el.play();
    } catch (err) {
      stop();
      if (typeof onFallback === 'function') onFallback();
      return;
    }
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(function () {
        stop();
        if (typeof onFallback === 'function') onFallback();
      });
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
    }
  });

  w.SafariAudio = {
    play: play,
    stop: stop,
    subscribe: subscribe,
    getPlayingKey: function () { return currentKey; },
    onError: null,
  };
})(window);
