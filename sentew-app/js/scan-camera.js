/* SEN TEW - lecture camera des codes-barres et QR (getUserMedia + BarcodeDetector).
   Si BarcodeDetector n'est pas disponible, la saisie manuelle reste la solution. */
(function () {
  'use strict';

  function supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
  function detectorAvailable() {
    return typeof window.BarcodeDetector === 'function';
  }

  /* Demarre la camera arriere dans videoEl.
     Retourne { stop: function() } ou null.
     onStatus(texte) : message d'etat ; onCode(texte) : code detecte. */
  function start(videoEl, onCode, onStatus) {
    onStatus = onStatus || function () {};
    if (!videoEl) return Promise.resolve(null);
    if (!supported()) {
      onStatus('Caméra indisponible sur cet appareil : saisis le code.');
      return Promise.resolve(null);
    }
    var stream = null;
    var timer = null;
    var stopped = false;
    var detector = null;
    var lastCode = '';
    var lastAt = 0;

    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    }).then(function (s) {
      stream = s;
      videoEl.srcObject = s;
      videoEl.setAttribute('playsinline', '');
      videoEl.muted = true;
      videoEl.style.display = 'block';
      return videoEl.play().catch(function () {});
    }).then(function () {
      if (detectorAvailable()) {
        try {
          var formats = ['qr_code', 'code_128', 'code_39', 'code_93', 'ean_13', 'itf', 'codabar'];
          try {
            if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
              detector = new window.BarcodeDetector({ formats: formats });
            } else {
              detector = new window.BarcodeDetector();
            }
          } catch (e1) {
            detector = new window.BarcodeDetector();
          }
          onStatus('Caméra prête : approche le code-barres ou le QR code.');
        } catch (e) {
          detector = null;
          onStatus('Détection automatique non prise en charge : saisis le code.');
        }
      } else {
        onStatus('Détection automatique non prise en charge sur ce navigateur : saisis le code.');
      }

      if (detector) {
        var tick = function () {
          if (stopped || !detector || !videoEl.videoWidth) return;
          detector.detect(videoEl).then(function (codes) {
            if (stopped || !codes || !codes.length) return;
            for (var i = 0; i < codes.length; i++) {
              var val = codes[i] && codes[i].rawValue ? String(codes[i].rawValue).trim() : '';
              if (!val) continue;
              var now = Date.now();
              if (val === lastCode && now - lastAt < 1800) continue;
              lastCode = val;
              lastAt = now;
              onCode(val);
              break;
            }
          }).catch(function () {});
        };
        timer = setInterval(tick, 320);
      }
      return {
        stop: function () {
          stopped = true;
          if (timer) { clearInterval(timer); timer = null; }
          try { if (videoEl.srcObject) videoEl.srcObject.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
          try { videoEl.srcObject = null; } catch (e) {}
        }
      };
    }).catch(function (err) {
      var msg = 'Caméra refusée ou indisponible : saisis le code.';
      try {
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
          msg = 'Accès caméra refusé : autorise la caméra ou saisis le code.';
        }
      } catch (e) {}
      onStatus(msg);
      if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
      return null;
    });
  }

  window.SENTEW_SCAN = {
    supported: supported,
    detectorAvailable: detectorAvailable,
    start: start
  };
})();
