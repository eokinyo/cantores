// Live MIDI / Mic / Offline status pill state + PWA update banner controller. Pure (no DOM).

export function getStatusPillState({
  midi = { state: 'idle', devices: [] },
  micActive = false,
  micSupported = true,
  online = true,
  swReady = false,
} = {}) {
  let midiItem;
  if (midi.state === 'connected') {
    const dev = Array.isArray(midi.devices) && midi.devices.length ? midi.devices[0] : 'USB Piano';
    midiItem = { label: 'MIDI: ' + dev, tone: 'ok', key: 'midi' };
  } else if (midi.state === 'waiting') {
    midiItem = { label: 'MIDI: Waiting', tone: 'muted', key: 'midi' };
  } else if (midi.state === 'unsupported') {
    midiItem = { label: 'MIDI: Unsupported', tone: 'warn', key: 'midi' };
  } else if (midi.state === 'denied') {
    midiItem = { label: 'MIDI: Denied', tone: 'warn', key: 'midi' };
  } else {
    midiItem = { label: 'MIDI: Not connected', tone: 'muted', key: 'midi' };
  }

  let micItem;
  if (micActive) {
    micItem = { label: 'Mic: Active', tone: 'ok', key: 'mic' };
  } else if (micSupported) {
    micItem = { label: 'Mic: Ready', tone: 'muted', key: 'mic' };
  } else {
    micItem = { label: 'Mic: Off', tone: 'warn', key: 'mic' };
  }

  let offlineItem;
  if (!online) {
    offlineItem = { label: 'Offline', tone: 'warn', key: 'offline' };
  } else if (swReady) {
    offlineItem = { label: 'Offline ready', tone: 'ok', key: 'offline' };
  } else {
    offlineItem = { label: 'Online', tone: 'muted', key: 'offline' };
  }

  return { midi: midiItem, mic: micItem, offline: offlineItem, items: [midiItem, micItem, offlineItem] };
}

/**
 * Calm 1-tap PWA update banner controller.
 * Detects waiting SW, posts SKIP_WAITING on user tap, reloads at most once on controllerchange, and supports dismiss.
 */
export function createUpdateBannerController({
  onShow = () => {},
  onHide = () => {},
  reload = () => {},
  hasController = () => true,
} = {}) {
  let waitingWorker = null;
  let dismissed = false;
  let reloading = false;
  let visible = false;

  const showFor = (worker) => {
    if (!worker || dismissed) return;
    waitingWorker = worker;
    visible = true;
    onShow(worker);
  };

  return {
    get visible() { return visible; },
    get dismissed() { return dismissed; },
    get waitingWorker() { return waitingWorker; },

    attachRegistration(reg) {
      if (!reg) return;
      if (reg.waiting) {
        showFor(reg.waiting);
      }
      if (typeof reg.addEventListener === 'function') {
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing || typeof installing.addEventListener !== 'function') return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && hasController()) {
              showFor(reg.waiting || installing);
            }
          });
        });
      }
    },

    applyUpdate() {
      if (!waitingWorker || typeof waitingWorker.postMessage !== 'function') return false;
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      return true;
    },

    handleControllerChange() {
      if (reloading) return false;
      reloading = true;
      visible = false;
      onHide();
      reload();
      return true;
    },

    dismiss() {
      dismissed = true;
      visible = false;
      onHide();
    },
  };
}
