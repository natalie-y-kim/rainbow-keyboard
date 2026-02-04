document.addEventListener("DOMContentLoaded", function(event) {

    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const globalGain = audioCtx.createGain();
    globalGain.gain.value = 0.8;
    globalGain.connect(audioCtx.destination);

    const envelope = {
        attack: 0.01,
        decay: 0.08,
        sustain: 0.6,
        release: 0.15
    };

    const keyboardFrequencyMap = {
    '90': 261.625565300598634,  //Z - C
    '83': 277.182630976872096, //S - C#
    '88': 293.664767917407560,  //X - D
    '68': 311.126983722080910, //D - D#
    '67': 329.627556912869929,  //C - E
    '86': 349.228231433003884,  //V - F
    '71': 369.994422711634398, //G - F#
    '66': 391.995435981749294,  //B - G
    '72': 415.304697579945138, //H - G#
    '78': 440.000000000000000,  //N - A
    '74': 466.163761518089916, //J - A#
    '77': 493.883301256124111,  //M - B
    '81': 523.251130601197269,  //Q - C
    '50': 554.365261953744192, //2 - C#
    '87': 587.329535834815120,  //W - D
    '51': 622.253967444161821, //3 - D#
    '69': 659.255113825739859,  //E - E
    '82': 698.456462866007768,  //R - F
    '53': 739.988845423268797, //5 - F#
    '84': 783.990871963498588,  //T - G
    '54': 830.609395159890277, //6 - G#
    '89': 880.000000000000000,  //Y - A
    '55': 932.327523036179832, //7 - A#
    '85': 987.766602512248223,  //U - B
}
    const startButton = document.getElementById("start");
    const waveformSelect = document.getElementById("waveform");

    const MIN_FREQ = 261.6255653; 
    const MAX_FREQ = 987.7666025; 

    function updateBackgroundFromActiveNotes() {
    const keys = Object.keys(activeOscillators);
    if (keys.length === 0) {
        document.body.style.backgroundColor = "";
        return;
    }

    const hues = keys.map(k => {
        const f = keyboardFrequencyMap[k];
        const t = Math.min(1, Math.max(0, (f - MIN_FREQ) / (MAX_FREQ - MIN_FREQ)));
        return 360 * t;
    });

    const avgHue = hues.reduce((a, b) => a + b, 0) / hues.length;
    document.body.style.backgroundColor = `hsl(${Math.round(avgHue)}, 70%, 85%)`;
    }

    startButton.addEventListener("click", async () => {
        if (audioCtx.state !== "running") {
            await audioCtx.resume();
        }
        startButton.disabled = true;
        startButton.textContent = "Audio Started";
    });

    window.addEventListener('keydown', keyDown, false);
    window.addEventListener('keyup', keyUp, false);
    window.addEventListener('blur', stopAllNotes, false);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stopAllNotes();
        }
    });

    let activeOscillators = {}
    const pressedKeysEl = document.getElementById("pressedKeys");
    const nowPlayingEl = document.getElementById("nowPlaying");

    // keycode -> physical key label
    const keyToKeyLabel = {
    '90':'Z','83':'S','88':'X','68':'D','67':'C','86':'V','71':'G','66':'B','72':'H','78':'N','74':'J','77':'M',
    '81':'Q','50':'2','87':'W','51':'3','69':'E','82':'R','53':'5','84':'T','54':'6','89':'Y','55':'7','85':'U'
    };

    // keycode -> note name label
    const keyToNoteName = {
    '90':'C','83':'C#','88':'D','68':'D#','67':'E','86':'F','71':'F#','66':'G','72':'G#','78':'A','74':'A#','77':'B',
    '81':'C','50':'C#','87':'D','51':'D#','69':'E','82':'F','53':'F#','84':'G','54':'G#','89':'A','55':'A#','85':'B'
    };
    

    function updateDisplays() {
    const keys = Object.keys(activeOscillators);
    if (keys.length === 0) {
        pressedKeysEl.textContent = "—";
        nowPlayingEl.textContent = "—";
        return;
    }

    pressedKeysEl.textContent = keys.map(k => keyToKeyLabel[k] || k).join(" ");
    nowPlayingEl.textContent   = keys.map(k => keyToNoteName[k] || "?").join(" ");
    }



    const TOTAL_BUDGET = 0.4;  
    const EPS = 0.0001;

    function renormalizeActiveNotes() {
    const keys = Object.keys(activeOscillators);
    const n = keys.length;
    if (n === 0) return;

    const now = audioCtx.currentTime;
    const perNotePeak = TOTAL_BUDGET / n;

    keys.forEach((k) => {
        const note = activeOscillators[k];
        note.noteGain.gain.cancelScheduledValues(now);
        note.noteGain.gain.setValueAtTime(Math.max(note.noteGain.gain.value, EPS), now);
        note.noteGain.gain.setTargetAtTime(perNotePeak, now, 0.02); // smooth rebalance
    });
    }


    function keyDown(event) {
        if (event.repeat) {
            return;
        }
        const key = (event.detail || event.which).toString();
        if (keyboardFrequencyMap[key] && !activeOscillators[key]) {
        playNote(key);
        }
    }

    function keyUp(event) {
        const key = (event.detail || event.which).toString();
        if (keyboardFrequencyMap[key] && activeOscillators[key]) {
            releaseNote(activeOscillators[key]);
            delete activeOscillators[key];
            renormalizeActiveNotes();
            updateDisplays();
            updateBackgroundFromActiveNotes();
        }
    }

    function playNote(key) {
        const osc = audioCtx.createOscillator();
        const noteGain = audioCtx.createGain();
        const peak = TOTAL_BUDGET; 

        osc.frequency.setValueAtTime(keyboardFrequencyMap[key], audioCtx.currentTime)
        osc.type = waveformSelect.value;
        const now = audioCtx.currentTime;
        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.exponentialRampToValueAtTime(peak, now + envelope.attack);
        noteGain.gain.exponentialRampToValueAtTime(
            Math.max(peak * envelope.sustain, 0.0001),
            now + envelope.attack + envelope.decay
        );
        noteGain.connect(globalGain);
        osc.connect(noteGain);
        osc.start();
        activeOscillators[key] = { osc, noteGain };
        renormalizeActiveNotes();
        updateDisplays();
        updateBackgroundFromActiveNotes();
    }
    
    function releaseNote(note) {
        const now = audioCtx.currentTime;
        note.noteGain.gain.cancelScheduledValues(now);
        note.noteGain.gain.setValueAtTime(Math.max(note.noteGain.gain.value, 0.0001), now);
        note.noteGain.gain.exponentialRampToValueAtTime(0.0001, now + envelope.release);
        note.osc.stop(now + envelope.release + 0.02);
    }

    function stopAllNotes() {
        Object.keys(activeOscillators).forEach((key) => {
            releaseNote(activeOscillators[key]);
        });
        activeOscillators = {};
        updateDisplays();
        updateBackgroundFromActiveNotes();
    }

});                 

