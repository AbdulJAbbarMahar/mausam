"""Installs the widget on an emulator, picks a place, adds it to the home screen and taps it, the way a person would."""
import pathlib, re, subprocess, sys, time

PACKAGE = "io.github.abduljabbarmahar.mausam"
SHOTS = pathlib.Path("widget/shots")


def adb(*args):
    return subprocess.run(["adb", *args], check=True, capture_output=True).stdout


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    xml = adb("exec-out", "cat", "/sdcard/ui.xml").decode("utf-8", "replace")
    for tag in re.findall(r"<node [^>]*>", xml):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", a["bounds"]))
        yield a, ((x1 + x2) // 2, (y1 + y2) // 2)


def find(test, what, tries=15):
    for _ in range(tries):
        for a, centre in nodes():
            if test(a):
                return a, centre
        time.sleep(2)
    shot("failed")
    sys.exit(f"not on screen: {what}. Visible: {[a['text'] for a, _ in nodes() if a.get('text')]}")


def text(words):
    return find(lambda a: words.lower() in a.get("text", "").lower(), words)


def tap(point):
    adb("shell", "input", "tap", *map(str, point))
    time.sleep(2)


def shot(name):
    SHOTS.mkdir(exist_ok=True)
    (SHOTS / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


adb("install", "-r", "widget/mausam-widget.apk")
adb("shell", "am", "start", "-W", "-n", f"{PACKAGE}/.MainActivity")
time.sleep(5)
tap(find(lambda a: a.get("class") == "android.widget.EditText", "search box")[1])
adb("shell", "input", "text", "Lahore")
adb("shell", "input", "keyevent", "66")
tap(find(lambda a: a.get("text", "").startswith("Lahore,"), "Lahore result")[1])
text("Widget shows: Lahore")
shot("setup")
tap(text("Add widget to home screen")[1])
tap(find(lambda a: re.fullmatch(r"(?i)add( to home screen| automatically)?", a.get("text", "")), "system Add button")[1])
adb("shell", "input", "keyevent", "3")
time.sleep(8)
reading = text("°")[0]["text"]
detail = text("High ")[0]["text"]
assert "Lahore" in detail, detail
shot("home")
print("widget reads:", reading, "|", detail)
tap(find(lambda a: re.match(r"\w+day, \d+ \w+", a.get("text", "")), "date on the widget")[1])
time.sleep(6)
top = adb("shell", "dumpsys", "activity", "activities").decode()
print("tapping the date opened:", re.findall(r"(?:topResumedActivity|ResumedActivity)[:=].*", top)[:1])
shot("after-tap")
