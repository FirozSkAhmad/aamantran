"""Makes the two sounds that belong to the sunrise design (engagement-dawn/music):

  sound-swell.mp3   a soft chord that rises and fades as the sky turns. Made here, from
                    nothing: the notes of F major (the major of the music's own key,
                    D minor), entering one after another from the lowest up, like light
                    spreading, with a little air and a long, soft echo.
  sound-chime.mp3   one "Magic Twinkle" (Universfield, Pixabay 244951: the sound the owner
                    chose for the card), tuned to C, a note of the same chord, for the
                    moment the sun shows over the hills.

The swell is set a little under the other story sounds (-20 LUFS), and the chime's peak
beside the card's twinkles, so both sit under the music.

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


def swell():
    length = 5.6
    t = np.arange(int(SR * length)) / SR
    # F3, C4, F4, A4, C5: each a little later and a little softer than the one below
    notes = [(174.61, 0.0, 1.0), (261.63, 0.25, 0.8), (349.23, 0.5, 0.7), (440.0, 0.8, 0.55), (523.25, 1.1, 0.35)]
    x = np.zeros((2, t.size))
    for hz, start, level in notes:
        on = np.clip((t - start) / 2.1, 0, 1)
        env = np.sin(on * np.pi / 2) ** 2 * np.exp(-np.clip(t - start - 2.4, 0, None) / 1.05)
        for ch, detune in enumerate((1.0015, 0.9985)):  # two voices a hair apart, one in each ear
            f = hz * detune
            tone = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * hz * t + 1.3) + 0.16 * np.sin(2 * np.pi * 2 * f * t) + 0.05 * np.sin(2 * np.pi * 3 * f * t)
            x[ch] += tone * env * level * (1 + 0.05 * np.sin(2 * np.pi * 0.21 * t + ch))
    # a little air over it: hiss with the low and the very high taken out
    air = rng.standard_normal((2, t.size))
    spec = np.fft.rfft(air, axis=1)
    freq = np.fft.rfftfreq(t.size, 1 / SR)
    spec *= np.exp(-(((np.log2(np.maximum(freq, 1)) - np.log2(2200)) / 0.9) ** 2))
    air = np.fft.irfft(spec, t.size, axis=1)
    air /= np.max(np.abs(air))
    x += air * 0.035 * np.sin(np.clip(t / 2.6, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.clip(t - 2.6, 0, None) / 0.9)
    x = echo(x)
    x[:, -int(SR * 0.4):] *= np.linspace(1, 0, int(SR * 0.4)) ** 2
    return x / np.max(np.abs(x)) * 0.7


def write_wav(path, x):
    with wave.open(path, 'wb') as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())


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
    finish(wav, 'sound-swell.mp3', -22)

    # the twinkle is a B flat; two semitones up is C. Its first third of a second is
    # near silent, so that goes, and it ends in a soft fade.
    rate = 48000 * 2 ** (2 / 12)
    wav = os.path.join(tmp, 'chime.wav')
    subprocess.run([FF, '-y', '-v', 'error', '-i', raw, '-af', f'aresample=48000,asetrate={rate:.0f},aresample=44100,atrim=0.28:2.6,asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=1.5:d=0.8', wav], check=True)
    finish(wav, 'sound-chime.mp3', -15)  # (so short a sound measures low: this puts its peak beside the card's twinkles)


if __name__ == '__main__':
    main()
