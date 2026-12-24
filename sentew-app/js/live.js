/* SEN TEW — Diffusion vidéo en direct (js/live.js)
   Les salles et les jetons sont créés côté serveur (RPC sentew_live_*).
   Aucune clé n'est stockée dans le navigateur : seul un jeton temporaire
   est remis par le serveur au vendeur ou au spectateur. */
window.SEN_LIVE = (function () {
  var SDK_URL = 'https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.min.js';
  var sdkPromise = null;

  function loadSdk() {
    if (window.LivekitClient) return Promise.resolve(window.LivekitClient);
    if (!sdkPromise) {
      sdkPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = SDK_URL; s.async = true;
        s.onload = function () {
          if (window.LivekitClient) resolve(window.LivekitClient);
          else reject(new Error('sdk'));
        };
        s.onerror = function () { reject(new Error('sdk')); };
        (document.head || document.documentElement).appendChild(s);
      });
    }
    return sdkPromise;
  }

  function connect(url, token) {
    return loadSdk().then(function (LK) {
      var Room = (LK && LK.Room) ? LK.Room : null;
      if (!Room) throw new Error('sdk');
      var room = new Room({ adaptiveStream: true, dynacast: true });
      return room.connect(url, token).then(function () { return { room: room, LK: LK }; });
    });
  }

  /* Publication caméra + micro pour le vendeur */
  function publish(room) {
    return room.localParticipant.setCameraEnabled(true).then(function () {
      return room.localParticipant.setMicrophoneEnabled(true).catch(function () {});
    });
  }

  /* Affichage des pistes distantes (spectateur ou retour local vendeur) */
  function attachRemote(room, container, onCount) {
    function refresh() {
      Array.prototype.forEach.call(container.querySelectorAll('.lk-attached'), function (el) { el.remove(); });
      var count = 0;
      room.remoteParticipants.forEach(function (p) {
        if (p.identity === room.localParticipant.identity) return;
        count++;
        p.trackPublications.forEach(function (pub) {
          if (!pub.track) return;
          if (pub.kind === 'video') {
            var el = pub.track.attach();
            el.autoplay = true;
            el.playsInline = true;
            el.className = 'lk-attached';
            el.style.cssText = 'width:100%;height:100%;object-fit:cover;position:absolute;inset:0;background:#000';
            container.appendChild(el);
          } else if (pub.kind === 'audio') {
            var ae = pub.track.attach();
            ae.autoplay = true;
            ae.className = 'lk-attached';
            ae.style.cssText = 'display:none';
            container.appendChild(ae);
          }
        });
      });
      if (onCount) onCount(count);
    }
    if (window.LivekitClient && window.LivekitClient.RoomEvent) {
      room.on(window.LivekitClient.RoomEvent.TrackSubscribed, refresh);
      room.on(window.LivekitClient.RoomEvent.TrackUnsubscribed, refresh);
      room.on(window.LivekitClient.RoomEvent.ParticipantConnected, refresh);
      room.on(window.LivekitClient.RoomEvent.ParticipantDisconnected, refresh);
    }
    room.on && room.on('trackSubscribed', refresh);
    room.on && room.on('participantDisconnected', refresh);
    refresh();
    return refresh;
  }

  function errorText(e) {
    var n = String((e && (e.name || e.message)) || '');
    if (/Permission|NotAllowed|NotReadable|Caméra|camera/i.test(n)) return 'Caméra ou micro refusé — autorise l\'accès dans ton navigateur puis réessaie.';
    if (/sdk|load/i.test(n)) return 'Le service vidéo n\'a pas pu se charger. Vérifie ta connexion puis réessaie.';
    return 'La connexion au direct a échoué. Vérifie ta connexion puis réessaie.';
  }

  return { loadSdk: loadSdk, connect: connect, publish: publish, attachRemote: attachRemote, errorText: errorText };
})();
