# Records the templates as smooth looping videos and stills for the landing page.
#
# The page runs on a virtual clock: time only moves when we step it, one display
# frame at a time, so every frame is captured however slowly the headless browser
# renders it. Needs `pip install playwright` and Microsoft Edge (or pass --chrome).
#
#   python tools/capture.py                 everything
#   python tools/capture.py engagement      one template
import io
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "media"
BASE = os.environ.get("BASE", "http://127.0.0.1:5180")  # (BASE=http://localhost:5190 for another port)
FPS = 30
STEP = 1000 / 60  # the page sees a 60 Hz display; every second frame is kept
VIEW = {"width": 390, "height": 844}
WIDTH = 640  # video width; height follows the phone's shape

VIRTUAL_TIME = """
(() => {
  let now = 0, queue = [], id = 0;
  const base = Date.now();
  performance.now = () => now;
  Date.now = () => base + now;
  window.requestAnimationFrame = (cb) => (queue.push([++id, cb]), id);
  window.cancelAnimationFrame = (n) => { queue = queue.filter(([k]) => k !== n); };
  // CSS animations (sparkles, the sheen on the names) follow the same clock
  window.__step = (ms) => {
    now += ms;
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = (a.currentTime || 0) + ms; }
    const q = queue; queue = []; for (const [, cb] of q) cb(now);
  };
})();
"""


def ffmpeg():
    # Windows can't start programs from paths this deep, so run a copy from a short one
    # (made once, then reused without searching).
    short = Path(tempfile.gettempdir()) / "capture-ffmpeg.exe"
    if short.exists():
        return str(short)
    hits = list(Path.home().glob("AppData/Local/Temp/claude/**/imageio_ffmpeg/binaries/ffmpeg*.exe"))
    if not hits:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    shutil.copy("\\\\?\\" + str(hits[0]), short)  # long-path prefix to read it at all
    return str(short)


class Recorder:
    def __init__(self, page):
        self.page = page
        self.frames = []

    def tick(self, seconds, keep=True, each=None):
        # Advances `seconds` of page time, keeping one frame per video frame.
        for i in range(round(seconds * FPS)):
            if each:
                each(i / max(1, round(seconds * FPS) - 1))
            self.page.evaluate(f"__step({STEP}); __step({STEP})")
            if keep:
                shot = self.page.screenshot(type="jpeg", quality=93)
                self.frames.append(Image.open(io.BytesIO(shot)).convert("RGB"))

    def save(self, name, loop_blend=0.6):
        frames = self.frames
        # Fade the end into the first frame so the loop has no seam.
        k = round(loop_blend * FPS)
        first = frames[0]
        for i in range(k):
            t = (i + 1) / k
            frames[-k + i] = Image.blend(frames[-k + i], first, t * t * (3 - 2 * t))
        tmp = OUT / f"_{name}"
        tmp.mkdir(parents=True, exist_ok=True)
        for i, f in enumerate(frames):
            f.save(tmp / f"{i:04d}.jpg", quality=95)
        subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(tmp / "%04d.jpg"),
                        # standard web video (BT.709, limited range, tagged), so every browser shows
                        # the true colours; tools/visual-check/media.mjs checks this. (setparams
                        # tags the frames themselves: ffmpeg 7 let untagged frames override the
                        # output's primaries and transfer, leaving them "unknown". Tags only; the
                        # pixels are untouched.)
                        "-vf", f"scale={WIDTH}:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
                        "-c:v", "libx264", "-profile:v", "high", "-level", "3.1", "-pix_fmt", "yuv420p",
                        "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                        "-crf", "22", "-preset", "slower", "-movflags", "+faststart", "-an", str(OUT / f"{name}.mp4")], check=True)
        for f in tmp.iterdir():
            f.unlink()
        tmp.rmdir()

    def still(self, name, frame=None):
        img = frame or Image.open(io.BytesIO(self.page.screenshot(type="jpeg", quality=93)))
        img = img.convert("RGB").resize((WIDTH, round(WIDTH * img.height / img.width)), Image.LANCZOS)
        img.save(OUT / f"{name}.jpg", quality=84, optimize=True, progressive=True)


def open_page(browser, url):
    page = browser.new_page(viewport=VIEW, device_scale_factor=2, is_mobile=True, has_touch=True)
    page.add_init_script(VIRTUAL_TIME)
    page.goto(url)
    # Loading waits on network and timers, which run in real time; keep the
    # virtual clock ticking until the page says it is ready.
    for _ in range(2000):
        if page.evaluate("document.body.classList.contains('ready')"):
            break
        page.evaluate(f"__step({STEP})")
        page.wait_for_timeout(15)
    else:
        raise RuntimeError(f"{url} never became ready")
    return page


def engagement(browser):
    page = open_page(browser, f"{BASE}/engagement-palace/?tier=high")
    rec = Recorder(page)
    rec.tick(2.6, keep=False)  # the flowers settle in
    rec.still("engagement-palace-start")
    # Guests play the invitation in steps, and its hint shows only at rest. The film
    # runs through in one go, jumping along the story, which would drop the hint in a
    # single frame, so here it fades out as the film moves on.
    page.evaluate("document.getElementById('hint').style.transition = 'opacity .45s, transform .45s'")

    def scroll(p):
        e = p * p * (3 - 2 * p)
        page.evaluate(f"window.__seek({e})")

    rec.tick(0.8)
    rec.tick(7.6, each=scroll)
    rec.tick(2.2)  # the petals settle on the finished card
    rec.still("engagement-palace-card", rec.frames[-1])
    rec.tick(1.6)
    rec.save("engagement-palace")
    page.close()


def wedding(browser):
    page = open_page(browser, f"{BASE}/wedding-gatefold/?tier=high")
    rec = Recorder(page)
    rec.tick(1.0, keep=False)
    rec.still("wedding-gatefold-start")
    rec.tick(0.9)
    page.evaluate("dispatchEvent(new PointerEvent('pointerup', { button: 0 }))")
    rec.tick(4.4)  # the seal breaks, the gates open and the names write themselves
    rec.still("wedding-gatefold-card", rec.frames[-1])
    page.evaluate("document.querySelector('#next').click()")
    rec.tick(2.6)
    page.evaluate("document.querySelector('#next').click()")
    rec.tick(2.6)
    rec.save("wedding-gatefold")
    page.close()
    # One still per colour theme, on the names page.
    for theme in ("blush", "ivory", "sage", "royal"):
        page = open_page(browser, f"{BASE}/wedding-gatefold/?tier=high&theme={theme}")
        rec = Recorder(page)
        rec.tick(0.3, keep=False)
        page.evaluate("dispatchEvent(new PointerEvent('pointerup', { button: 0 }))")
        rec.tick(4.6, keep=False)
        rec.still(f"wedding-gatefold-{theme}")
        page.close()


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = {"engagement": engagement, "wedding": wedding}
    pick = [a for a in sys.argv[1:] if a in jobs] or list(jobs)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome" if "--chrome" in sys.argv else "msedge", headless=True,
                                    args=["--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required"])
        for name in pick:
            print("recording", name, flush=True)
            jobs[name](browser)
        browser.close()
    print("done", flush=True)
