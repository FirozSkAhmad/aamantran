"""Makes the three sounds that belong to the sunrise design (engagement-dawn/music).

The owner asked for the sounds to be chosen for them (15 Nov 2026), so each was chosen
by measuring the music it plays over ("Love BGM", love-bgm.mp3), not by guessing:

- The music's notes. It is in D minor over a bass that stays on A almost throughout,
  with a lot of E and C, and hardly any B flat. Of every note and pair of notes, D and A
  together (the key's own open fifth) grate against it least at every moment of the
  track. An F major chord, the first idea, has its F a semitone above all that E.
- Where the music leaves room. Its energy is from 300 Hz to 5 kHz; above 5 kHz it is
  14 dB down. A sound up there is heard at a low level without covering the flute.
- What a phone can play. Most guests listen on a phone's own speaker, which gives
  almost nothing below 300 Hz, so nothing here depends on a low note.

  sound-swell.mp3   as the sky turns: D and A, entering one after another from the
                    lowest up like light spreading, in a register a phone can play,
                    with a soft high shimmer of air above the music, and a long echo.
  sound-chime.mp3   as the sun shows: one "Magic Twinkle" (Universfield, Pixabay
                    244951, the sound the owner chose for the card). Its ring is all
                    above 5 kHz, too high for the ear to hear as notes; of every tuning,
                    three semitones up sits best with the music, and is the brightest.
  sound-flight.mp3  the flight across the lake and in through the arch: a soft rise of
                    air that grows as we gather speed, into the swoosh the owner liked
                    first ("Copyright Free Swoosh", DRAGON-STUDIO, Pixabay 487669, the
                    palace design's flowers), placed so that its loudest moment is the
                    moment we pass through.

    python tools/sounds/dawn.py                      downloads the twinkle from Pixabay
    python tools/sounds/dawn.py --twinkle raw.mp3    or uses a copy you already have

Needs numpy and imageio-ffmpeg (pip install numpy imageio-ffmpeg).
"""
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
import wave

import imageio_ffmpeg
import numpy as np

FF = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'engagement-dawn', 'music')
SWOOSH = os.path.join(ROOT, 'engagement-palace', 'music', 'sound-swoosh.mp3')
TWINKLE = 'https://cdn.pixabay.com/audio/2024/09/27/audio_13e824e22a.mp3'
SR = 44100
rng = np.random.default_rng(7)  # the same sound every time it is made


def lufs(path):
    r = subprocess.run([FF, '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r)[-1])


def finish(src, name, loudness):
    """Sets the loudness, keeps the peaks safe and writes the mp3."""
    gain = loudness - lufs(src)
    dest = os.path.join(OUT, name)
    subprocess.run([FF, '-y', '-v', 'error', '-i', src, '-af', f'volume={gain:.1f}dB,alimiter=limit=0.89', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', dest], check=True)
    print(f'{name}: {lufs(dest):.1f} LUFS, {os.path.getsize(dest) // 1024} KB')


def read(path):
    """A sound file as two channels of numbers."""
    raw = subprocess.run([FF, '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float64).reshape(-1, 2).T / 32768


def write_wav(path, x):
    with wave.open(path, 'wb') as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())


def echo(x, seconds=2.4, wet=0.38):
    """A long, soft room: the sound through a burst of noise that dies away."""
    n = int(SR * seconds)
    tail = np.exp(-6.9 * np.arange(n) / n)  # 60 dB down by the end
    out = []
    for ch in range(2):
        ir = rng.standard_normal(n) * tail
        ir[: int(SR * 0.012)] = 0  # a breath before the first reflection
        ir /= np.sqrt(np.sum(ir**2))
        out.append(np.convolve(x[ch], ir))  # as long as the sound and the room together, less one sample
    dry = np.pad(x, ((0, 0), (0, n - 1)))
    return dry * (1 - wet) + np.array(out) * wet * 0.9


def air(n, low, high):
    """Hiss, with everything outside a band of pitch taken out softly: air."""
    spec = np.fft.rfft(rng.standard_normal((2, n)), axis=1)
    freq = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    centre, width = (np.log2(low) + np.log2(high)) / 2, (np.log2(high) - np.log2(low)) / 2
    spec *= np.exp(-(((np.log2(freq) - centre) / width) ** 4))
    x = np.fft.irfft(spec, n, axis=1)
    return x / np.max(np.abs(x))


def swell():
    t = np.arange(int(SR * 5.2)) / SR
    # D and A, three octaves of them. The lowest is for headphones and good speakers;
    # the ones from D4 up are what a phone plays. Each enters a little after the one below.
    notes = [(146.83, 0.0, 0.5), (220.0, 0.15, 0.55), (293.66, 0.3, 0.85), (440.0, 0.55, 1.0), (587.33, 0.85, 0.8), (880.0, 1.15, 0.36)]
    x = np.zeros((2, t.size))
    for hz, start, level in notes:
        on = np.clip((t - start) / 1.9, 0, 1)
        env = np.sin(on * np.pi / 2) ** 2 * np.exp(-np.clip(t - start - 2.2, 0, None) / 0.95)
        for ch, detune in enumerate((1.0015, 0.9985)):  # two voices a hair apart, one in each ear
            f = hz * detune
            tone = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * hz * t + 1.3) + 0.14 * np.sin(2 * np.pi * 2 * f * t) + 0.04 * np.sin(2 * np.pi * 3 * f * t)
            x[ch] += tone * env * level * (1 + 0.05 * np.sin(2 * np.pi * 0.21 * t + ch))
    x /= np.max(np.abs(x))
    # the shimmer of air above the music: it comes with the upper notes, trembles a
    # little like leaves, and goes before they do
    rise = np.sin(np.clip((t - 0.6) / 2.2, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(t - 2.8, 0, None) / 0.7)
    tremble = 1 + 0.25 * np.sin(2 * np.pi * 5.3 * t + 0.6 * np.sin(2 * np.pi * 0.7 * t))
    x += air(t.size, 4200, 9000) * rise * tremble * 0.3  # (at a quarter of this it measured 30 dB under the notes: not heard)
    x = echo(x)
    x[:, -int(SR * 0.4):] *= np.linspace(1, 0, int(SR * 0.4)) ** 2
    return x / np.max(np.abs(x)) * 0.7


def flight():
    lead = 1.25  # seconds of rising air before the swoosh
    swoosh = read(SWOOSH)
    n = int(SR * lead) + swoosh.shape[1]
    t = np.arange(n) / SR
    # the air: low and soft, of the swoosh's own family, growing as we gather speed and
    # dropping away as the swoosh takes over
    grow = np.clip(t / (lead + 0.3), 0, 1) ** 2.4 * np.exp(-np.clip(t - (lead + 0.3), 0, None) / 0.16)
    x = air(n, 280, 1500) * grow * 0.22
    x[:, int(SR * lead):] += swoosh
    x = echo(x, 1.2, 0.14)
    return x / np.max(np.abs(x)) * 0.8


def main():
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    raw = sys.argv[sys.argv.index('--twinkle') + 1] if '--twinkle' in sys.argv else os.path.join(tmp, 'twinkle.mp3')
    if not os.path.exists(raw):
        req = urllib.request.Request(TWINKLE, headers={'User-Agent': 'Mozilla/5.0'})
        with open(raw, 'wb') as f:
            f.write(urllib.request.urlopen(req, timeout=60).read())

    wav = os.path.join(tmp, 'swell.wav')
    write_wav(wav, swell())
    finish(wav, 'sound-swell.mp3', -22)  # a little under the other story sounds (-20)

    wav = os.path.join(tmp, 'flight.wav')
    write_wav(wav, flight())
    finish(wav, 'sound-flight.mp3', -20)

    # the twinkle, three semitones up. Its first third of a second is near silent, so
    # that goes, and it ends in a soft fade. (So short a sound measures low: -15 puts
    # its peak beside the card's twinkles.)
    rate = 48000 * 2 ** (3 / 12)
    wav = os.path.join(tmp, 'chime.wav')
    subprocess.run([FF, '-y', '-v', 'error', '-i', raw, '-af', f'aresample=48000,asetrate={rate:.0f},aresample=44100,atrim=0.26:2.4,asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=1.4:d=0.7', wav], check=True)
    finish(wav, 'sound-chime.mp3', -15)


if __name__ == '__main__':
    main()
