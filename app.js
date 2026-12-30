(() => {
  "use strict";

  const STORAGE_KEY = "stageclock-state-v1";
  const DEFAULT_TEXT_COLOR = "#ffffff";
  const DEFAULT_BG_COLOR = "#000000";
  const MODES = new Set(["time", "countdown", "agenda"]);
  const SAMPLE_ROWS = [
    ["Time", "Title", "Speaker", "Duration"],
    ["09:00", "Welcome & Opening", "Jane Doe", 10],
    ["09:10", "Keynote: The Future of Stagecraft", "John Smith", 45],
    ["10:00", "Lighting Design Basics", "Alice Lee", 30],
    ["10:30", "Coffee Break", "", 15],
    ["10:45", "Sound Engineering Panel", "Bob Chen", 60],
    ["11:45", "Closing Remarks", "Jane Doe", 10],
  ];

  const state = {
    mode: "time",
    agenda: [],
    currentIndex: -1,
    timer: {
      totalSeconds: 300,
      remainingSeconds: 300,
      running: false,
      status: "Ready",
      overtime: false,
      endsAt: null,
    },
    settings: {
      textColor: DEFAULT_TEXT_COLOR,
      bgColor: DEFAULT_BG_COLOR,
      showUpNext: true,
    },
  };

  const els = {};
  let clockInterval = null;
  let timerInterval = null;
  let audioContext = null;
  let agendaEditIndex = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    els.modes = {
      time: byId("mode-time"),
      countdown: byId("mode-countdown"),
      agenda: byId("mode-agenda"),
    };
    els.modeButtons = Array.from(document.querySelectorAll("[data-modebtn]"));
    els.clockTime = byId("clock-time");
    els.clockDate = byId("clock-date");
    els.countdownStatus = byId("countdown-status");
    els.countdownDisplay = byId("countdown-display");
    els.countdownCurrentTime = byId("countdown-current-time");
    els.btnRestart = byId("btn-restart");
    els.btnPreviousSpeaker = byId("btn-previous-speaker");
    els.btnNextSpeaker = byId("btn-next-speaker");
    els.upNext = byId("up-next");
    els.upNextTitle = byId("up-next-title");
    els.upNextSpeaker = byId("up-next-speaker");
    els.upNextTime = byId("up-next-time");
    els.agendaList = byId("agenda-list");
    els.settingsPanel = byId("settings-panel");
    els.openSettings = byId("open-settings");
    els.closeSettings = byId("close-settings");
    els.inputMinutes = byId("input-minutes");
    els.inputSeconds = byId("input-seconds");
    els.btnStart = byId("btn-start");
    els.btnPause = byId("btn-pause");
    els.btnReset = byId("btn-reset");
    els.btnStop = byId("btn-stop");
    els.agendaFile = byId("agenda-file");
    els.btnLoadSample = byId("btn-load-sample");
    els.btnClearAgenda = byId("btn-clear-agenda");
    els.agendaSummary = byId("agenda-summary");
    els.agendaEditor = byId("agenda-editor");
    els.agendaEditForm = byId("agenda-edit-form");
    els.agendaEditTitle = byId("edit-agenda-title");
    els.agendaEditSpeaker = byId("edit-agenda-speaker");
    els.agendaEditTime = byId("edit-agenda-time");
    els.agendaEditDuration = byId("edit-agenda-duration");
    els.btnCancelAgendaEdit = byId("btn-cancel-agenda-edit");
    els.colorText = byId("color-text");
    els.colorBg = byId("color-bg");
    els.btnResetColors = byId("btn-reset-colors");
    els.showUpNext = byId("show-up-next");
    els.btnFullscreen = byId("btn-fullscreen");
    els.btnFullscreenFab = byId("btn-fullscreen-fab");
    els.btnPresenter = byId("btn-presenter");
    els.presenterOverlay = byId("presenter-overlay");
    els.closePresenter = byId("close-presenter");
    els.presenterCurrentTitle = byId("presenter-current-title");
    els.presenterCurrentSpeaker = byId("presenter-current-speaker");
    els.presenterCurrentTime = byId("presenter-current-time");
    els.presenterNextTitle = byId("presenter-next-title");
    els.presenterNextSpeaker = byId("presenter-next-speaker");
    els.presenterNextTime = byId("presenter-next-time");
    els.presenterCountdown = byId("presenter-countdown");
    els.presenterStatus = byId("presenter-status");
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function formatClock(date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function formatDate(date) {
    return date.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  function formatSeconds(totalSeconds) {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${pad(minutes)}:${pad(seconds)}`;
  }

  function formatTime(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    }
    if (value === null || value === undefined || value === "") {
      return "";
    }
    const text = String(value).trim();
    const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) {
      return text;
    }
    return `${match[1].padStart(2, "0")}:${match[2]}`;
  }

  function formatAgendaTime(value) {
    const seconds = timeToSeconds(value);
    return seconds === null ? formatTime(value) : secondsToTime(seconds);
  }

  function timeToSeconds(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.getHours() * 3600 + value.getMinutes() * 60 + value.getSeconds();
    }
    const match = String(value ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) {
      return null;
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3] || 0);
    if (hours > 23 || minutes > 59 || seconds > 59) {
      return null;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }

  function secondsToTime(totalSeconds) {
    const normalized = ((Math.round(totalSeconds) % 86400) + 86400) % 86400;
    const hours = Math.floor(normalized / 3600);
    const minutes = Math.floor((normalized % 3600) / 60);
    const seconds = normalized % 60;
    const base = `${pad(hours)}:${pad(minutes)}`;
    return seconds ? `${base}:${pad(seconds)}` : base;
  }

  function addSecondsToTime(value, seconds) {
    const start = timeToSeconds(value);
    const duration = Number(seconds);
    if (start === null || !Number.isFinite(duration)) {
      return "";
    }
    return secondsToTime(start + duration);
  }

  function getAgendaEndTime(item) {
    return addSecondsToTime(item.time, (parseDuration(item.duration) || 0) * 60);
  }

  function recalculateAgendaTimes(startIndex) {
    const firstItem = state.agenda[startIndex];
    let nextStart = firstItem ? timeToSeconds(firstItem.time) : null;
    if (nextStart === null) {
      return false;
    }
    for (let index = startIndex; index < state.agenda.length; index += 1) {
      const item = state.agenda[index];
      item.time = secondsToTime(nextStart);
      nextStart += (parseDuration(item.duration) || 0) * 60;
    }
    return true;
  }

  function normaliseTime(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return formatAgendaTime(value);
    }
    if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 1) {
      const totalSeconds = Math.round(value * 24 * 60 * 60) % 86400;
      return secondsToTime(totalSeconds);
    }
    return formatAgendaTime(value);
  }

  function parseDuration(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value > 0 ? value : null;
    }
    const match = String(value ?? "").match(/\d+(?:[.,]\d+)?/);
    if (!match) {
      return null;
    }
    const parsed = Number(match[0].replace(",", "."));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  function formatDuration(value) {
    if (value === null || value === undefined || value === "") {
      return "";
    }
    return `${value} min`;
  }

  function normaliseAgenda(items) {
    if (!Array.isArray(items)) {
      return [];
    }
    return items
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        time: formatAgendaTime(item.time),
        title: String(item.title || "Untitled"),
        speaker: String(item.speaker || ""),
        duration: parseDuration(item.duration),
      }));
  }

  function findColumn(header, names) {
    for (const name of names) {
      const index = header.indexOf(name);
      if (index !== -1) {
        return index;
      }
    }
    for (const name of names) {
      const index = header.findIndex((cell) => cell.includes(name));
      if (index !== -1) {
        return index;
      }
    }
    return -1;
  }

  function parseAgendaRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return [];
    }
    const header = rows[0].map((cell) => String(cell ?? "").trim().toLowerCase());
    const timeColumn = findColumn(header, ["time", "start time", "starttime", "start"]);
    const titleColumn = findColumn(header, ["title", "item", "name", "session", "topic"]);
    const speakerColumn = findColumn(header, ["speaker", "presenter", "host", "by"]);
    const durationColumn = findColumn(header, ["duration", "length", "mins", "minutes"]);
    const items = [];

    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      if (!Array.isArray(row) || row.every((cell) => String(cell ?? "").trim() === "")) {
        continue;
      }
      const rawTitle = titleColumn === -1 ? "" : row[titleColumn];
      const title = String(rawTitle ?? "").trim();
      if (!title && timeColumn === -1) {
        continue;
      }
      items.push({
        time: timeColumn === -1 ? "" : normaliseTime(row[timeColumn]),
        title: title || "Untitled",
        speaker: speakerColumn === -1 ? "" : String(row[speakerColumn] ?? "").trim(),
        duration: durationColumn === -1 ? null : parseDuration(row[durationColumn]),
      });
    }
    return items;
  }

  function saveState() {
    const payload = {
      mode: state.mode,
      agenda: state.agenda,
      currentIndex: state.currentIndex,
      timer: {
        totalSeconds: state.timer.totalSeconds,
      },
      settings: state.settings,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      return;
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const data = JSON.parse(raw);
      if (MODES.has(data.mode)) {
        state.mode = data.mode;
      }
      if (Array.isArray(data.agenda)) {
        state.agenda = normaliseAgenda(data.agenda);
      }
      if (Number.isInteger(data.currentIndex)) {
        const maximumIndex = state.agenda.length - 1;
        state.currentIndex = Math.max(-1, Math.min(data.currentIndex, maximumIndex));
      }
      if (data.timer) {
        const totalSeconds = Number(data.timer.totalSeconds);
        if (Number.isFinite(totalSeconds) && totalSeconds >= 0) {
          state.timer.totalSeconds = Math.round(totalSeconds);
          state.timer.remainingSeconds = state.timer.totalSeconds;
        }
      }
      if (data.settings) {
        if (/^#[0-9a-f]{6}$/i.test(data.settings.textColor || "")) {
          state.settings.textColor = data.settings.textColor;
        }
        if (/^#[0-9a-f]{6}$/i.test(data.settings.bgColor || "")) {
          state.settings.bgColor = data.settings.bgColor;
        }
        if (typeof data.settings.showUpNext === "boolean") {
          state.settings.showUpNext = data.settings.showUpNext;
        }
      }
    } catch {
      return;
    }
  }

  function setTimerStatus(status) {
    state.timer.status = status;
    els.countdownStatus.textContent = status;
    els.presenterStatus.textContent = status;
  }

  function renderTimer() {
    const remaining = state.timer.remainingSeconds;
    const overtime = state.timer.overtime || remaining < 0;
    const warning = !overtime && remaining <= 300 && remaining > 60;
    const danger = !overtime && remaining <= 60;
    const display = `${overtime ? "+" : ""}${formatSeconds(Math.abs(remaining))}`;
    els.countdownDisplay.textContent = display;
    els.presenterCountdown.textContent = display;
    [els.countdownDisplay, els.presenterCountdown].forEach((element) => {
      element.classList.toggle("warn", warning);
      element.classList.toggle("danger", danger);
      element.classList.toggle("overtime", overtime);
    });
    els.btnStart.disabled = state.timer.running;
    els.btnPause.disabled = !state.timer.running;
  }

  function syncTimerInputs() {
    els.inputMinutes.value = String(Math.floor(state.timer.totalSeconds / 60));
    els.inputSeconds.value = String(state.timer.totalSeconds % 60);
  }

  function stopTimerInterval() {
    if (timerInterval !== null) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function updateRemainingFromClock() {
    if (!state.timer.running || !state.timer.endsAt) {
      return;
    }
    state.timer.remainingSeconds = Math.ceil((state.timer.endsAt - Date.now()) / 1000);
  }

  function startTimer() {
    if (state.timer.running) {
      return;
    }
    state.timer.overtime = state.timer.overtime || state.timer.remainingSeconds < 0;
    if (state.timer.totalSeconds <= 0 && !state.timer.overtime) {
      setTimerStatus("Set a duration");
      renderTimer();
      return;
    }
    if (state.timer.remainingSeconds === 0 && !state.timer.overtime) {
      state.timer.remainingSeconds = state.timer.totalSeconds;
    }
    state.timer.running = true;
    state.timer.endsAt = Date.now() + state.timer.remainingSeconds * 1000;
    setTimerStatus(state.timer.overtime ? "Overtime" : "Running");
    stopTimerInterval();
    timerInterval = window.setInterval(tickTimer, 250);
    renderTimer();
  }

  function pauseTimer() {
    if (!state.timer.running) {
      return;
    }
    updateRemainingFromClock();
    if (state.timer.remainingSeconds <= 0 && !state.timer.overtime) {
      state.timer.overtime = true;
      playAlarm();
    }
    state.timer.running = false;
    state.timer.endsAt = null;
    stopTimerInterval();
    setTimerStatus(state.timer.overtime ? "Overtime paused" : "Paused");
    renderTimer();
  }

  function resetTimer() {
    state.timer.running = false;
    state.timer.endsAt = null;
    stopTimerInterval();
    state.timer.remainingSeconds = state.timer.totalSeconds;
    state.timer.overtime = false;
    setTimerStatus("Ready");
    renderTimer();
  }

  function stopTimer() {
    state.timer.running = false;
    state.timer.endsAt = null;
    stopTimerInterval();
    setTimerStatus("Stopped");
    renderTimer();
  }

  function tickTimer() {
    if (!state.timer.running) {
      return;
    }
    updateRemainingFromClock();
    if (!state.timer.overtime && state.timer.remainingSeconds <= 0) {
      state.timer.overtime = true;
      setTimerStatus("Overtime");
      playAlarm();
    }
    renderTimer();
  }

  function playAlarm() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        return;
      }
      if (!audioContext) {
        audioContext = new AudioContextClass();
      }
      if (audioContext.state === "suspended") {
        audioContext.resume();
      }
      const now = audioContext.currentTime;
      for (let index = 0; index < 3; index += 1) {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const start = now + index * 0.5;
        oscillator.type = "sine";
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.4);
      }
    } catch {
      return;
    }
  }

  function loadCurrentItemDuration() {
    const item = state.agenda[state.currentIndex];
    if (!item || !item.duration) {
      return;
    }
    const totalSeconds = Math.max(0, Math.round(item.duration * 60));
    state.timer.totalSeconds = totalSeconds;
    state.timer.remainingSeconds = totalSeconds;
    state.timer.running = false;
    state.timer.endsAt = null;
    state.timer.overtime = false;
    stopTimerInterval();
    syncTimerInputs();
    setTimerStatus("Ready");
    renderTimer();
    saveState();
  }

  function selectAgendaItem(index, loadDuration = false) {
    if (index < -1 || index >= state.agenda.length) {
      return;
    }
    state.currentIndex = index;
    if (loadDuration) {
      loadCurrentItemDuration();
    }
    renderAgenda();
    updateUpNext();
    updatePresenter();
    saveState();
  }

  function goToSpeaker(index) {
    const item = state.agenda[index];
    if (!item) {
      return;
    }
    stopTimer();
    item.time = secondsToTime(timeToSeconds(new Date()));
    recalculateAgendaTimes(index);
    selectAgendaItem(index, true);
    if (item.duration) {
      startTimer();
    }
    els.agendaSummary.textContent = `Speaker started at ${formatAgendaTime(item.time)}. Agenda recalculated.`;
    saveState();
  }

  function goToNextSpeaker() {
    goToSpeaker(state.currentIndex + 1);
  }

  function goToPreviousSpeaker() {
    goToSpeaker(state.currentIndex - 1);
  }

  function restartAgenda() {
    goToSpeaker(0);
  }

  function openAgendaEditor(index) {
    const item = state.agenda[index];
    if (!item) {
      return;
    }
    agendaEditIndex = index;
    const previousItem = state.agenda[index - 1];
    els.agendaEditTitle.value = item.title || "";
    els.agendaEditSpeaker.value = item.speaker || "";
    els.agendaEditTime.value = item.time || (previousItem ? getAgendaEndTime(previousItem) : "");
    els.agendaEditDuration.value = item.duration ?? "";
    els.agendaEditor.hidden = false;
    els.agendaEditTitle.focus();
  }

  function closeAgendaEditor() {
    els.agendaEditor.hidden = true;
    agendaEditIndex = null;
  }

  function saveAgendaItem(event) {
    event.preventDefault();
    if (agendaEditIndex === null) {
      return;
    }
    const item = state.agenda[agendaEditIndex];
    if (!item) {
      closeAgendaEditor();
      return;
    }
    const title = els.agendaEditTitle.value.trim();
    const speaker = els.agendaEditSpeaker.value.trim();
    const start = normaliseTime(els.agendaEditTime.value);
    const duration = parseDuration(els.agendaEditDuration.value);
    if (!title || timeToSeconds(start) === null || !duration) {
      window.alert("Enter a title, a valid start time, and a duration greater than zero.");
      return;
    }
    const previousStart = item.time;
    const previousDuration = item.duration;
    item.title = title;
    item.speaker = speaker;
    item.time = start;
    item.duration = duration;
    const scheduleChanged = previousStart !== start || previousDuration !== duration;
    if (scheduleChanged) {
      recalculateAgendaTimes(agendaEditIndex);
    }
    if (agendaEditIndex === state.currentIndex && previousDuration !== duration) {
      loadCurrentItemDuration();
    }
    renderAgenda();
    updateUpNext();
    updatePresenter();
    els.agendaSummary.textContent = scheduleChanged
      ? `Updated agenda item ${agendaEditIndex + 1}. Later start and end times recalculated.`
      : `Updated agenda item ${agendaEditIndex + 1}.`;
    closeAgendaEditor();
    saveState();
  }

  function renderAgenda() {
    els.agendaList.replaceChildren();
    if (state.agenda.length === 0) {
      const message = document.createElement("p");
      message.className = "hint";
      message.textContent = "No agenda loaded. Open settings to import an Excel/CSV file.";
      els.agendaList.append(message);
      return;
    }

    state.agenda.forEach((item, index) => {
      const itemElement = document.createElement("div");
      itemElement.className = "agenda-item";
      if (index < state.currentIndex) {
        itemElement.classList.add("completed");
      }
      if (index === state.currentIndex) {
        itemElement.classList.add("current");
      }
      if (index === state.currentIndex + 1) {
        itemElement.classList.add("next");
      }

      const selectButton = document.createElement("button");
      selectButton.type = "button";
      selectButton.className = "agenda-select";

      const time = document.createElement("span");
      time.className = "ag-time";
      const start = formatAgendaTime(item.time);
      const end = getAgendaEndTime(item);
      time.textContent = start && end ? `${start}–${end}` : start || "—";

      const body = document.createElement("span");
      body.className = "ag-body";
      const title = document.createElement("span");
      title.className = "ag-title";
      title.textContent = item.title || "Untitled";
      const speaker = document.createElement("span");
      speaker.className = "ag-speaker";
      speaker.textContent = item.speaker || "";
      body.append(title, speaker);

      const duration = document.createElement("span");
      duration.className = "ag-duration";
      duration.textContent = formatDuration(item.duration);

      selectButton.append(time, body, duration);
      selectButton.addEventListener("click", () => selectAgendaItem(index, true));

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "agenda-edit";
      editButton.textContent = "Edit";
      editButton.setAttribute("aria-label", `Edit ${item.title || "Untitled"}`);
      editButton.addEventListener("click", () => openAgendaEditor(index));

      itemElement.append(selectButton, editButton);
      els.agendaList.append(itemElement);
    });
  }

  function updateUpNext() {
    const nextItem = state.agenda[state.currentIndex + 1];
    els.btnRestart.hidden = state.agenda.length === 0;
    els.btnPreviousSpeaker.hidden = state.currentIndex <= 0;
    els.btnNextSpeaker.hidden = !nextItem;
    const visible = state.settings.showUpNext && state.mode === "countdown" && Boolean(nextItem);
    els.upNext.hidden = !visible;
    els.modes.countdown.classList.toggle("has-up-next", visible);
    if (!visible) {
      return;
    }
    els.upNextTitle.textContent = nextItem.title || "Untitled";
    els.upNextSpeaker.textContent = nextItem.speaker ? `· ${nextItem.speaker}` : "";
    const time = formatAgendaTime(nextItem.time);
    els.upNextTime.textContent = time ? `· ${time}` : "";
  }

  function updatePresenter() {
    const current = state.agenda[state.currentIndex];
    const next = state.agenda[state.currentIndex + 1];
    els.presenterCurrentTitle.textContent = current ? current.title || "Untitled" : "—";
    els.presenterCurrentSpeaker.textContent = current ? current.speaker || "" : "";
    els.presenterCurrentTime.textContent = current ? formatAgendaTime(current.time) : "";
    els.presenterNextTitle.textContent = next ? next.title || "Untitled" : "—";
    els.presenterNextSpeaker.textContent = next ? next.speaker || "" : "";
    els.presenterNextTime.textContent = next ? formatAgendaTime(next.time) : "";
  }

  function setMode(mode) {
    if (!MODES.has(mode)) {
      return;
    }
    state.mode = mode;
    Object.entries(els.modes).forEach(([key, element]) => {
      element.hidden = key !== mode;
    });
    els.modeButtons.forEach((button) => {
      const active = button.dataset.modebtn === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (mode === "agenda") {
      renderAgenda();
    }
    if (mode === "countdown") {
      updateUpNext();
    }
    saveState();
  }

  function applyAppearance() {
    document.documentElement.style.setProperty("--text-color", state.settings.textColor);
    document.documentElement.style.setProperty("--bg-color", state.settings.bgColor);
  }

  function resetColors() {
    state.settings.textColor = DEFAULT_TEXT_COLOR;
    state.settings.bgColor = DEFAULT_BG_COLOR;
    els.colorText.value = DEFAULT_TEXT_COLOR;
    els.colorBg.value = DEFAULT_BG_COLOR;
    applyAppearance();
    saveState();
  }

  function openSettings() {
    els.settingsPanel.hidden = false;
    document.body.classList.add("settings-open");
  }

  function closeSettings() {
    els.settingsPanel.hidden = true;
    document.body.classList.remove("settings-open");
  }

  function openPresenter() {
    updatePresenter();
    renderTimer();
    els.presenterOverlay.hidden = false;
  }

  function closePresenter() {
    els.presenterOverlay.hidden = true;
  }

  function toggleFullscreen() {
    const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement;
    if (!fullscreenElement) {
      const target = document.documentElement;
      const request = target.requestFullscreen || target.webkitRequestFullscreen || target.mozRequestFullScreen || target.msRequestFullscreen;
      if (!request) {
        window.alert("Fullscreen is not supported by this browser.");
        return;
      }
      try {
        const result = request.call(target);
        if (result && typeof result.catch === "function") {
          result.catch(() => window.alert("Fullscreen could not be started. Your browser or embedded view may be blocking it."));
        }
      } catch {
        window.alert("Fullscreen could not be started. Your browser or embedded view may be blocking it.");
      }
      return;
    }
    const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
    if (!exit) {
      return;
    }
    try {
      const result = exit.call(document);
      if (result && typeof result.catch === "function") {
        result.catch(() => window.alert("Fullscreen could not be exited."));
      }
    } catch {
      window.alert("Fullscreen could not be exited.");
    }
  }

  function setTimerFromInputs() {
    const minutes = Math.max(0, Math.min(999, Number.parseInt(els.inputMinutes.value, 10) || 0));
    const seconds = Math.max(0, Math.min(59, Number.parseInt(els.inputSeconds.value, 10) || 0));
    state.timer.totalSeconds = minutes * 60 + seconds;
    state.timer.remainingSeconds = state.timer.totalSeconds;
    state.timer.running = false;
    state.timer.endsAt = null;
    state.timer.overtime = false;
    stopTimerInterval();
    syncTimerInputs();
    setTimerStatus("Ready");
    renderTimer();
    saveState();
  }

  function handleAgendaFile(file) {
    if (!file) {
      return;
    }
    if (typeof window.XLSX === "undefined") {
      window.alert("The Excel parser is still loading. Please try again in a moment.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target.result);
        const workbook = window.XLSX.read(data, { type: "array", cellDates: true });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = window.XLSX.utils.sheet_to_json(firstSheet, { header: 1, blankrows: false });
        const items = parseAgendaRows(rows);
        if (items.length === 0) {
          window.alert("No agenda rows found. Ensure columns include Time, Title, Speaker, Duration.");
          return;
        }
        state.agenda = items;
        state.currentIndex = -1;
        resetTimer();
        renderAgenda();
        updateUpNext();
        updatePresenter();
        els.agendaSummary.textContent = `Loaded ${items.length} agenda item(s).`;
        saveState();
      } catch (error) {
        window.alert(`Failed to read file: ${error.message}`);
      }
    };
    reader.onerror = () => window.alert("Failed to read file.");
    reader.readAsArrayBuffer(file);
  }

  function loadSampleAgenda() {
    state.agenda = parseAgendaRows(SAMPLE_ROWS);
    state.currentIndex = -1;
    resetTimer();
    renderAgenda();
    updateUpNext();
    updatePresenter();
    els.agendaSummary.textContent = `Loaded ${state.agenda.length} sample agenda item(s).`;
    saveState();
  }

  function clearAgenda() {
    state.agenda = [];
    state.currentIndex = -1;
    resetTimer();
    renderAgenda();
    updateUpNext();
    updatePresenter();
    els.agendaSummary.textContent = "Agenda cleared.";
    saveState();
  }

  function handleKeydown(event) {
    if (!els.agendaEditor.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAgendaEditor();
      }
      return;
    }
    const target = event.target;
    const tagName = target && target.tagName;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(tagName) || (target && target.isContentEditable)) {
      return;
    }

    switch (event.key) {
      case " ":
        event.preventDefault();
        if (state.timer.running) {
          pauseTimer();
        } else {
          startTimer();
        }
        break;
      case "r":
      case "R":
        resetTimer();
        break;
      case "f":
      case "F":
        toggleFullscreen();
        break;
      case "s":
      case "S":
        if (els.settingsPanel.hidden) {
          openSettings();
        } else {
          closeSettings();
        }
        break;
      case "1":
        setMode("time");
        break;
      case "2":
        setMode("countdown");
        break;
      case "3":
        setMode("agenda");
        break;
      case "ArrowRight":
        if (state.currentIndex < state.agenda.length - 1) {
          selectAgendaItem(state.currentIndex + 1, true);
        }
        break;
      case "ArrowLeft":
        if (state.currentIndex > 0) {
          selectAgendaItem(state.currentIndex - 1, true);
        }
        break;
      case "Escape":
        if (!els.presenterOverlay.hidden) {
          closePresenter();
        } else if (!els.settingsPanel.hidden) {
          closeSettings();
        }
        break;
      default:
        break;
    }
  }

  function bindEvents() {
    els.modeButtons.forEach((button) => {
      button.addEventListener("click", () => setMode(button.dataset.modebtn));
    });
    els.openSettings.addEventListener("click", openSettings);
    els.closeSettings.addEventListener("click", closeSettings);
    els.closePresenter.addEventListener("click", closePresenter);
    els.agendaEditForm.addEventListener("submit", saveAgendaItem);
    els.btnCancelAgendaEdit.addEventListener("click", closeAgendaEditor);
    els.inputMinutes.addEventListener("change", setTimerFromInputs);
    els.inputSeconds.addEventListener("change", setTimerFromInputs);
    els.btnStart.addEventListener("click", startTimer);
    els.btnPause.addEventListener("click", pauseTimer);
    els.btnReset.addEventListener("click", resetTimer);
    els.btnStop.addEventListener("click", stopTimer);
    els.btnRestart.addEventListener("click", restartAgenda);
    els.btnPreviousSpeaker.addEventListener("click", goToPreviousSpeaker);
    els.btnNextSpeaker.addEventListener("click", goToNextSpeaker);
    els.agendaFile.addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      handleAgendaFile(file);
    });
    els.btnLoadSample.addEventListener("click", loadSampleAgenda);
    els.btnClearAgenda.addEventListener("click", clearAgenda);
    els.colorText.addEventListener("input", () => {
      state.settings.textColor = els.colorText.value;
      applyAppearance();
      saveState();
    });
    els.colorBg.addEventListener("input", () => {
      state.settings.bgColor = els.colorBg.value;
      applyAppearance();
      saveState();
    });
    els.btnResetColors.addEventListener("click", resetColors);
    els.showUpNext.addEventListener("change", () => {
      state.settings.showUpNext = els.showUpNext.checked;
      updateUpNext();
      saveState();
    });
    els.btnFullscreen.addEventListener("click", toggleFullscreen);
    els.btnFullscreenFab.addEventListener("click", toggleFullscreen);
    els.btnPresenter.addEventListener("click", openPresenter);
    document.addEventListener("keydown", handleKeydown);
  }

  function tickClock() {
    const now = new Date();
    els.clockTime.textContent = formatClock(now);
    els.clockDate.textContent = formatDate(now);
    els.countdownCurrentTime.textContent = formatClock(now);
  }

  function startClock() {
    tickClock();
    if (clockInterval !== null) {
      window.clearInterval(clockInterval);
    }
    clockInterval = window.setInterval(tickClock, 1000);
  }

  function init() {
    cacheElements();
    loadState();
    syncTimerInputs();
    els.colorText.value = state.settings.textColor;
    els.colorBg.value = state.settings.bgColor;
    els.showUpNext.checked = state.settings.showUpNext;
    applyAppearance();
    bindEvents();
    startClock();
    setMode(state.mode);
    renderTimer();
    renderAgenda();
    updateUpNext();
    updatePresenter();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
