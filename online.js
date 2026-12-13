// Supabase Online Multiplayer & High Score Manager

const OnlineManager = (() => {
  const SUPABASE_URL = 'https://fdnbohkxuhxmuvoletmg.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_fecxk5etyuI8bYLWRFs5WQ_6VHgw7zT';

  let client = null;
  let channel = null;
  let hostedRoomCode = null;
  let heartbeatTimer = null;
  let cachedLocation = null;

  // WebRTC Peer-to-Peer DataChannel for low-latency input/state streaming (Supabase Realtime used for signaling + fallback)
  let rtcPeer = null;
  let rtcChannel = null;
  let rtcReady = false;
  let rtcPendingCandidates = [];
  let rtcCallbacks = null;
  const RTC_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  async function fetchPlayerLocation() {
    if (cachedLocation) return cachedLocation;
    try {
      const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const j = await res.json();
        const parts = [j.city, j.country_name].filter(Boolean);
        if (parts.length) {
          cachedLocation = parts.join(', ');
          return cachedLocation;
        }
      }
    } catch {}
    try {
      const res2 = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3000) });
      if (res2.ok) {
        const j2 = await res2.json();
        const parts = [j2.city, j2.country].filter(Boolean);
        if (parts.length) {
          cachedLocation = parts.join(', ');
          return cachedLocation;
        }
      }
    } catch {}
    cachedLocation = 'Unknown';
    return cachedLocation;
  }

  function isExcludedGeoLocation(loc) {
    if (!loc) return false;
    const norm = String(loc).trim().toLowerCase();
    return norm.includes('fort worth') && (norm.includes('united states') || norm.endsWith(', us'));
  }

  function getClient() {
    if (!client && window.supabase && typeof window.supabase.createClient === 'function') {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
    return client;
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  async function fetchHighScores(limit = 15) {
    const sb = getClient();
    if (!sb) return [];
    const { data, error } = await sb
      .from('br_high_scores')
      .select('id, player_name, fighter_id, mode, score, wins, location, clear_time, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      console.warn('High score fetch error:', error.message);
      return [];
    }
    return data || [];
  }

  async function submitHighScore({ playerName, fighterId, mode, score, wins, clearTime = null }) {
    const sb = getClient();
    if (!sb || !playerName) return false;
    const loc = await fetchPlayerLocation();
    const { error } = await sb.from('br_high_scores').insert({
      player_name: playerName.slice(0, 24),
      fighter_id: fighterId,
      mode,
      score: Math.max(0, Math.round(score)),
      wins: Math.max(0, Math.round(wins)),
      location: isExcludedGeoLocation(loc) ? null : loc,
      clear_time: clearTime
    });
    if (error) {
      console.warn('High score insert error:', error.message);
      return false;
    }
    return true;
  }

  async function listWaitingRooms() {
    const sb = getClient();
    if (!sb) return [];
    const { data, error } = await sb
      .from('br_rooms')
      .select('code, host_name, host_fighter, status, last_heartbeat, created_at')
      .eq('status', 'waiting')
      .order('created_at', { ascending: false })
      .limit(12);
    if (error) {
      console.warn('listWaitingRooms error:', error.message);
      return [];
    }
    return data || [];
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  async function closeHostedRoom() {
    stopHeartbeat();
    const sb = getClient();
    if (!sb || !hostedRoomCode) return;
    const codeToClose = hostedRoomCode;
    hostedRoomCode = null;
    await sb.from('br_rooms').update({ status: 'closed' }).eq('code', codeToClose);
  }

  async function hostRoom(hostName, hostFighter) {
    const sb = getClient();
    if (!sb) throw new Error('Supabase client unavailable');
    await closeHostedRoom();
    const code = generateRoomCode();
    const nowIso = new Date().toISOString();
    const { error } = await sb.from('br_rooms').insert({
      code,
      host_name: hostName.slice(0, 20),
      host_fighter: hostFighter || 'pending',
      status: 'waiting',
      last_heartbeat: nowIso
    });
    if (error) throw error;
    hostedRoomCode = code;
    heartbeatTimer = setInterval(async () => {
      if (!hostedRoomCode) return;
      await sb
        .from('br_rooms')
        .update({ last_heartbeat: new Date().toISOString() })
        .eq('code', hostedRoomCode)
        .eq('status', 'waiting');
    }, 8000);
    return code;
  }

  async function joinRoom(code, guestName, guestFighter) {
    const sb = getClient();
    if (!sb) throw new Error('Supabase client unavailable');
    const cleanCode = code.trim().toUpperCase();
    const { data: room, error: fetchErr } = await sb
      .from('br_rooms')
      .select('*')
      .eq('code', cleanCode)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!room) throw new Error('Room not found');
    if (room.status !== 'waiting') throw new Error('Room is already full or finished');

    const { error: updErr } = await sb
      .from('br_rooms')
      .update({
        guest_name: guestName.slice(0, 20),
        guest_fighter: guestFighter || 'pending',
        status: 'playing'
      })
      .eq('code', cleanCode);

    if (updErr) throw updErr;
    return room;
  }

  function connectChannel(
    code,
    {
      onGuestJoin,
      onFighterPick,
      onStagePick,
      onStageHover,
      onRemoteInput,
      onRemoteState,
      onPauseToggle,
      onMatchEnd,
      onRematchRequest,
      onRematchAccept,
      onRematchDecline,
      onPeerLeave
    }
  ) {
    const sb = getClient();
    if (!sb) return null;
    disconnectChannel();

    channel = sb.channel(`br-match-${code.toUpperCase()}`, {
      config: { broadcast: { self: false } }
    });
    rtcCallbacks = { onRemoteInput, onRemoteState };

    function closeWebRTC() {
      rtcReady = false;
      rtcPendingCandidates = [];
      if (rtcChannel) {
        try { rtcChannel.close(); } catch {}
        rtcChannel = null;
      }
      if (rtcPeer) {
        try { rtcPeer.close(); } catch {}
        rtcPeer = null;
      }
    }

    function wireDataChannel(dc) {
      rtcChannel = dc;
      dc.onopen = () => {
        rtcReady = true;
      };
      dc.onclose = () => {
        rtcReady = false;
      };
      dc.onerror = () => {
        rtcReady = false;
      };
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (!msg || !rtcCallbacks) return;
          if (msg.event === 'input' && rtcCallbacks.onRemoteInput) {
            rtcCallbacks.onRemoteInput(msg.payload);
          } else if (msg.event === 'state' && rtcCallbacks.onRemoteState) {
            rtcCallbacks.onRemoteState(msg.payload);
          }
        } catch {}
      };
    }

    async function initWebRTC(isInitiator) {
      if (typeof RTCPeerConnection !== 'function' || !channel) return;
      closeWebRTC();
      try {
        const pc = new RTCPeerConnection(RTC_CONFIG);
        rtcPeer = pc;
        pc.onicecandidate = (ev) => {
          if (ev.candidate && channel) {
            channel.send({
              type: 'broadcast',
              event: 'rtc_signal',
              payload: { type: 'ice', candidate: ev.candidate }
            });
          }
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            rtcReady = false;
          }
        };
        if (isInitiator) {
          wireDataChannel(pc.createDataChannel('br-net', { ordered: false, maxRetransmits: 0 }));
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          channel.send({
            type: 'broadcast',
            event: 'rtc_signal',
            payload: { type: 'offer', sdp: pc.localDescription }
          });
        } else {
          pc.ondatachannel = (ev) => wireDataChannel(ev.channel);
        }
      } catch {
        closeWebRTC();
      }
    }

    async function handleRtcSignal(payload) {
      if (!payload || typeof RTCPeerConnection !== 'function') return;
      try {
        if (payload.type === 'offer') {
          await initWebRTC(false);
          if (!rtcPeer) return;
          await rtcPeer.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const cand of rtcPendingCandidates) {
            await rtcPeer.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          rtcPendingCandidates = [];
          const answer = await rtcPeer.createAnswer();
          await rtcPeer.setLocalDescription(answer);
          channel.send({
            type: 'broadcast',
            event: 'rtc_signal',
            payload: { type: 'answer', sdp: rtcPeer.localDescription }
          });
        } else if (payload.type === 'answer' && rtcPeer) {
          await rtcPeer.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const cand of rtcPendingCandidates) {
            await rtcPeer.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          rtcPendingCandidates = [];
        } else if (payload.type === 'ice' && payload.candidate) {
          if (rtcPeer && rtcPeer.remoteDescription) {
            await rtcPeer.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
          } else {
            rtcPendingCandidates.push(payload.candidate);
          }
        }
      } catch {
        rtcReady = false;
      }
    }

    let peerLeftFired = false;
    function notifyPeerLeave() {
      if (peerLeftFired) return;
      peerLeftFired = true;
      if (onPeerLeave) onPeerLeave();
    }

    channel
      .on('broadcast', { event: 'guest_join' }, ({ payload }) => {
        if (onGuestJoin) onGuestJoin(payload);
        initWebRTC(true);
      })
      .on('broadcast', { event: 'rtc_signal' }, ({ payload }) => {
        handleRtcSignal(payload);
      })
      .on('broadcast', { event: 'fighter_pick' }, ({ payload }) => {
        if (onFighterPick) onFighterPick(payload);
      })
      .on('broadcast', { event: 'stage_pick' }, ({ payload }) => {
        if (onStagePick) onStagePick(payload);
      })
      .on('broadcast', { event: 'stage_hover' }, ({ payload }) => {
        if (onStageHover) onStageHover(payload);
      })
      .on('broadcast', { event: 'input' }, ({ payload }) => {
        if (onRemoteInput) onRemoteInput(payload);
      })
      .on('broadcast', { event: 'state' }, ({ payload }) => {
        if (onRemoteState) onRemoteState(payload);
      })
      .on('broadcast', { event: 'pause_toggle' }, ({ payload }) => {
        if (onPauseToggle) onPauseToggle(payload);
      })
      .on('broadcast', { event: 'match_end' }, ({ payload }) => {
        if (onMatchEnd) onMatchEnd(payload);
      })
      .on('broadcast', { event: 'rematch_request' }, ({ payload }) => {
        if (onRematchRequest) onRematchRequest(payload);
      })
      .on('broadcast', { event: 'rematch_accept' }, () => {
        if (onRematchAccept) onRematchAccept();
      })
      .on('broadcast', { event: 'rematch_decline' }, () => {
        if (onRematchDecline) onRematchDecline();
      })
      .on('broadcast', { event: 'leave' }, () => {
        notifyPeerLeave();
      })
      .on('presence', { event: 'leave' }, () => {
        notifyPeerLeave();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && channel) {
          channel.track({ online: true }).catch(() => {});
        }
      });

    return channel;
  }

  function sendBroadcast(event, payload) {
    if ((event === 'input' || event === 'state') && rtcReady && rtcChannel && rtcChannel.readyState === 'open') {
      try {
        rtcChannel.send(JSON.stringify({ event, payload }));
        return;
      } catch {
        rtcReady = false;
      }
    }
    if (!channel) return;
    channel.send({ type: 'broadcast', event, payload });
  }

  function disconnectChannel(delayMs = 0) {
    stopHeartbeat();
    rtcReady = false;
    rtcPendingCandidates = [];
    rtcCallbacks = null;
    if (rtcChannel) {
      try { rtcChannel.close(); } catch {}
      rtcChannel = null;
    }
    if (rtcPeer) {
      try { rtcPeer.close(); } catch {}
      rtcPeer = null;
    }
    const sb = getClient();
    if (channel && sb) {
      const ch = channel;
      channel = null;
      if (delayMs > 0) {
        setTimeout(() => { try { sb.removeChannel(ch); } catch {} }, delayMs);
      } else {
        sb.removeChannel(ch);
      }
    }
  }

  async function verifyAdminLogin(username, password) {
    const sb = getClient();
    if (!sb) return false;
    const { data, error } = await sb.rpc('admin_verify_login', {
      p_username: username,
      p_password: password
    });
    if (error) return false;
    return data === true;
  }

  function getAdminClient(username, password) {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') return null;
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      global: {
        headers: {
          'x-admin-user': username,
          'x-admin-pass': password
        }
      }
    });
  }

  async function deleteHighScoreAsAdmin(username, password, id) {
    const adminSb = getAdminClient(username, password);
    if (!adminSb) return false;
    const { error } = await adminSb.from('br_high_scores').delete().eq('id', id);
    return !error;
  }

  async function clearAllHighScoresAsAdmin(username, password) {
    const adminSb = getAdminClient(username, password);
    if (!adminSb) return false;
    const { error } = await adminSb.from('br_high_scores').delete().gt('id', 0);
    return !error;
  }

  async function logPlayerVisit({ playerName, mode, fighterId }) {
    const sb = getClient();
    if (!sb) return false;
    const loc = await fetchPlayerLocation();
    if (isExcludedGeoLocation(loc)) return false;
    const { error } = await sb.from('br_traffic_logs').insert({
      player_name: (playerName || 'Guest').slice(0, 24),
      mode: mode || 'arcade',
      fighter_id: fighterId || null,
      location: loc
    });
    return !error;
  }

  async function fetchTrafficLogsAsAdmin(username, password, limit = 50) {
    const adminSb = getAdminClient(username, password);
    if (!adminSb) return [];
    const { data, error } = await adminSb
      .from('br_traffic_logs')
      .select('id, player_name, mode, fighter_id, location, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return [];
    return data || [];
  }

  async function deleteTrafficLogAsAdmin(username, password, id) {
    const adminSb = getAdminClient(username, password);
    if (!adminSb) return false;
    const { error } = await adminSb.from('br_traffic_logs').delete().eq('id', id);
    return !error;
  }

  return {
    fetchHighScores,
    submitHighScore,
    verifyAdminLogin,
    deleteHighScoreAsAdmin,
    clearAllHighScoresAsAdmin,
    logPlayerVisit,
    fetchTrafficLogsAsAdmin,
    deleteTrafficLogAsAdmin,
    listWaitingRooms,
    hostRoom,
    closeHostedRoom,
    stopHeartbeat,
    joinRoom,
    connectChannel,
    sendBroadcast,
    disconnectChannel
  };
})();
window.OnlineManager = OnlineManager;
