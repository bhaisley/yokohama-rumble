(() => {
    "use strict";

    const game = window.YR = window.YR || {};
    const scriptURL = document.currentScript?.src || new URL("audio/audio.js", document.baseURI);
    const directory = new URL(".", scriptURL);
    const locationTracks = ["streets", "terminal", "flight", "arrival", "title"];
    const music = new window.Audio();
    const decoded = new Map();
    const lastPlayed = new Map();
    const activeSounds = new Set();
    const interfaceSounds = new Set(["select", "join", "belt", "win", "lose", "boss"]);
    const dryHits = new Set(["punch", "kick", "hit", "heavy", "guard", "bark", "step"]);
    const eventVolumes = { step: 0.44, hurt: 0.75, bark: 0.88, select: 0.76, win: 0.95 };
    let context, effectsBus;
    let unlocked = false, muted = false, paused = false;
    let scene = "menu", boss = false, openingCue = "", playingTrack = "", musicFade;

    music.preload = "none";
    music.loop = true;
    music.volume = 0.46;

    // A same-directory classic script loads under both file:// and HTTPS.
    if (!game.effectBank) {
        const bankScript = document.createElement("script");
        bankScript.src = new URL("effects.js", directory).href;
        document.head.appendChild(bankScript);
    }

    const magnitudes = Float32Array.from({ length: 128 }, (_, n) => (Math.pow(256, n / 127) - 1) / 255);

    function createAudioGraph() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (context || !AudioContext) return;
        context = new AudioContext({ latencyHint: "interactive" });
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -13;
        limiter.knee.value = 12;
        limiter.ratio.value = 4;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.12;
        effectsBus = context.createGain();
        effectsBus.gain.value = muted ? 0 : 0.88;
        effectsBus.connect(limiter);
        limiter.connect(context.destination);
    }

    function currentTrack() {
        if (openingCue) return openingCue;
        if (scene === "menu" || scene === "win") return "title";
        if (scene === "lose") return "";
        if (boss) return scene === 4 ? "finals" : "boss";
        return locationTracks[scene] || "streets";
    }

    function syncOutput() {
        const silent = muted || document.hidden;
        if (effectsBus) effectsBus.gain.setTargetAtTime(silent ? 0 : 0.88, context.currentTime, 0.009);
        const target = currentTrack();
        music.muted = muted;
        music.loop = !openingCue;
        if (!unlocked || silent || paused || !target) {
            clearInterval(musicFade);
            music.pause();
            return;
        }
        if (playingTrack !== target) {
            playingTrack = target;
            music.src = new URL(target + ".mp3", directory).href;
            music.volume = 0.02;
        }
        if (music.paused) {
            // The same media element retains its gesture permission through stage changes.
            const attempt = music.play();
            if (attempt) attempt.catch(() => { /* A subsequent player gesture retries playback. */ });
        }
        clearInterval(musicFade);
        const targetVolume = boss && typeof scene === "number" ? 0.50 : 0.46;
        const startVolume = music.volume;
        const started = performance.now();
        musicFade = setInterval(() => {
            const progress = Math.min(1, (performance.now() - started) / 235);
            music.volume = startVolume + (targetVolume - startVolume) * progress;
            if (progress === 1) clearInterval(musicFade);
        }, 22);
    }

    function unlock() {
        unlocked = true;
        createAudioGraph();
        const resuming = context && context.state !== "running" ? context.resume() : null;
        syncOutput();
        return resuming ? resuming.catch(() => {}) : Promise.resolve();
    }

    function effectBuffer(name) {
        if (decoded.has(name)) return decoded.get(name);
        const bank = game.powerCueBank?.samples[name] ? game.powerCueBank : game.effectBank;
        const encoded = bank?.samples[name];
        if (!encoded) return null;
        const bytes = atob(encoded);
        const buffer = context.createBuffer(1, bytes.length, bank.sampleRate);
        const waveform = buffer.getChannelData(0);
        for (let i = 0; i < bytes.length; i++) {
            const code = bytes.charCodeAt(i);
            waveform[i] = (code & 128 ? -1 : 1) * magnitudes[code & 127];
        }
        decoded.set(name, buffer);
        return buffer;
    }

    function sfx(name, stereoPosition = 0) {
        if (!context || !unlocked || muted || document.hidden || (paused && !interfaceSounds.has(name))) return;
        const now = context.currentTime;
        const interval = name === "step" ? 0.073 : 0.022;
        if (now - (lastPlayed.get(name) ?? -Infinity) < interval) return;
        const buffer = effectBuffer(name);
        if (!buffer) return;
        if (activeSounds.size >= 24) {
            const oldest = activeSounds.values().next().value;
            oldest.stop();
            activeSounds.delete(oldest);
        }
        lastPlayed.set(name, now);
        const source = context.createBufferSource();
        const level = context.createGain();
        const pan = context.createStereoPanner?.();
        source.buffer = buffer;
        if (dryHits.has(name)) source.playbackRate.value = 0.96 + Math.random() * 0.08;
        level.gain.value = eventVolumes[name] ?? 1;
        source.connect(level);
        if (pan) {
            pan.pan.value = Math.max(-1, Math.min(1, Number(stereoPosition) || 0));
            level.connect(pan);
            pan.connect(effectsBus);
        } else {
            level.connect(effectsBus);
        }
        activeSounds.add(source);
        source.onended = () => {
            activeSounds.delete(source);
            source.disconnect();
            level.disconnect();
            pan?.disconnect();
        };
        source.start(now);
    }

    function setScene(nextScene, nextBoss = false) {
        if (scene === nextScene && boss === !!nextBoss) return;
        scene = nextScene;
        boss = !!nextBoss;
        openingCue = scene === 4 ? (boss ? "boss" : "japan") : "";
        syncOutput();
    }

    function setMuted(value) {
        muted = !!value;
        syncOutput();
    }

    function setPaused(value) {
        paused = !!value;
        syncOutput();
    }

    music.addEventListener("ended", () => {
        if (!openingCue || playingTrack !== openingCue) return;
        openingCue = "";
        syncOutput();
    });
    document.addEventListener("visibilitychange", syncOutput);
    game.Audio = { unlock, setMuted, setScene, setPaused, sfx };
})();
