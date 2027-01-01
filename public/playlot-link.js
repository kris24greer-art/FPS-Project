// Playlot link, version 2. Copy this file into a game and load it before the game's other scripts. Then, once:
//   PlaylotLink.place(() => 'Mission 2, Pinefall, by the river bridge', renderer.domElement);
// The text is one short line that says where the player is. It is read once a second. The canvas is optional.
// It lets the Playlot site note where somebody was when they said something, take a small picture of that moment,
// send the sound to the headphones picked on the site, and show the game to the other person in a call. Outside Playlot it does nothing.
window.PlaylotLink = (() => {
  if (window.parent === window) return { place() { } };
  const HOME = /^(https:\/\/playlot\.kris24greer\.workers\.dev|http:\/\/localhost:\d+)$/, sound = new Set(); let read = () => document.title, view = () => document.querySelector('canvas'), last = null, home = '', out = null;
  const now = () => { try { return String(read() || '').replace(/\s+/g, ' ').slice(0, 200); } catch { return ''; } }, tell = v => home && parent.postMessage(v, home);
  const where = () => { const t = now(); if (home && t !== last) { last = t; tell({ playlot: 'where', text: t }); } };
  // Right after the game has drawn a frame is the only moment a WebGL picture can be read. A frame in which the game drew nothing reads as black, so then it tries the next one
  const tiny = document.createElement('canvas'); tiny.width = 32; tiny.height = 18;
  const look = (id, tries = 0) => requestAnimationFrame(() => {
    const c = view(); if (!c || !c.width) return; try {
      const g = tiny.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 32, 18); if (tries < 60 && g.getImageData(0, 0, 32, 18).data.every((v, i) => i % 4 === 3 || v < 6)) return look(id, tries + 1);
      const k = Math.min(1, 960 / c.width), o = document.createElement('canvas'), text = now(); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); o.toBlob(b => b && tell({ playlot: 'picture', id, text, blob: b }), 'image/jpeg', .7);
    } catch { }
  });
  // Shows the 3D picture to the other person, straight from this browser to theirs. The site only passes the addresses along
  const shows = {}, end = id => { const s = shows[id]; if (!s) return; delete shows[id]; s.pc.close(); s.film.getTracks().forEach(t => t.stop()); };
  const show = async m => {
    if (!m.on) return end(m.id); const c = view(); if (!c?.captureStream || !window.RTCPeerConnection) return tell({ playlot: 'show', id: m.id, no: true }); end(m.id);
    const film = c.captureStream(24), pc = new RTCPeerConnection({ iceServers: m.ice || [] }), t = film.getVideoTracks()[0]; shows[m.id] = { pc, film, wait: [] }; t.contentHint = 'motion'; pc.onicecandidate = e => e.candidate && tell({ playlot: 'signal', id: m.id, ice: e.candidate.toJSON() }); pc.onconnectionstatechange = () => pc.connectionState === 'failed' && end(m.id);
    pc.addTransceiver(t, { direction: 'sendonly', streams: [film], sendEncodings: [{ maxBitrate: 25e5, scaleResolutionDownBy: Math.max(1, c.width / 1280) }] }); await pc.setLocalDescription(); tell({ playlot: 'signal', id: m.id, desc: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
  };
  const signal = async m => { const s = shows[m.id]; if (!s) return; try { if (m.desc) { await s.pc.setRemoteDescription(m.desc); for (const i of s.wait.splice(0)) await s.pc.addIceCandidate(i); } else if (m.ice) s.pc.remoteDescription ? await s.pc.addIceCandidate(m.ice) : s.wait.push(m.ice); } catch { } };
  const route = async c => { if (out === null || !c.setSinkId) return; try { const d = out && (await navigator.mediaDevices.enumerateDevices()).find(x => x.kind === 'audiooutput' && x.label === out); await c.setSinkId(d ? d.deviceId : ''); } catch { } };
  for (const k of ['AudioContext', 'webkitAudioContext']) if (window[k]) window[k] = new Proxy(window[k], { construct(C, a, N) { const c = Reflect.construct(C, a, N === window[k] ? C : N); sound.add(c); route(c); return c; } });
  addEventListener('message', e => { if (e.source !== parent || !HOME.test(e.origin) || !e.data?.playlot) return; home = e.origin; const m = e.data; if (m.playlot === 'hello') { last = null; where(); } else if (m.playlot === 'look') look(m.id); else if (m.playlot === 'show') show(m); else if (m.playlot === 'signal') signal(m); else if (m.playlot === 'speaker') { out = String(m.label || ''); sound.forEach(route); } });
  setInterval(where, 1000); return { place(fn, canvas) { read = fn; if (canvas) view = typeof canvas === 'function' ? canvas : () => canvas; } };
})();
