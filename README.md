# Midnight Clock — an Übersicht desktop widget for macOS

![Midnight Clock widget](screenshot.png)

A big, minimal clock and date for your desktop, with a small status panel underneath:

- **Clock & date**: large thin digits, updates every second, follows your Mac's time zone
- **Battery**: Mac battery level and charging state
- **Weather**: current temperature and conditions (from [wttr.in](https://wttr.in), cached for 15 minutes)
- **Wi‑Fi**: network name and signal strength
- **Audio**: the current output device
- **Bluetooth**: connected devices and their battery levels, where available

It's drawn see‑through over your wallpaper and shows on every connected display.

## Install

1. Install [Übersicht](https://tracesof.net/uebersicht/) (free, open source), or with Homebrew:
   ```bash
   brew install --cask ubersicht
   ```
2. Download [`midnight-clock.widget.zip`](midnight-clock.widget.zip), unzip it, and copy the `midnight-clock.widget` folder into your widgets folder:
   ```bash
   cp -R midnight-clock.widget "$HOME/Library/Application Support/Übersicht/widgets/"
   ```
3. Übersicht picks it up automatically. To show it on every screen, click the **Ü** menu‑bar icon, open the widget's submenu and pick the all‑screens option.

### Optional

- For a more accurate audio‑output name, install `switchaudio-osx` (`brew install switchaudio-osx`). Without it, the widget falls back to `system_profiler`.

## Notes

- Everything is read locally with built‑in macOS tools (`date`, `pmset`, `system_profiler`, `networksetup`, `ipconfig`, `ioreg`, `wdutil`). The only network request is the weather lookup to wttr.in.
- Small cache files are written to `/tmp` (`ubersicht_weather_cache.txt`, `ubersicht_sys_cache.txt`) so the slower checks don't run every second.
- Looks best on a dark wallpaper.

## Bonus widget: Recent Clips

![Recent Clips widget](screenshots/recent-clips.png)

A small panel in the bottom‑right corner that keeps the **last 20 things you copied**. **Click any clip to copy it back** to your clipboard ("COPIED" flashes in green), then paste it anywhere.

- The panel has a fixed height and scrolls to show older clips.
- Clips are saved exactly as copied (line breaks and special characters included), up to 10,000 bytes each.
- History is kept in `/tmp/ubersicht_clip_history.b64`, which macOS clears when you restart.

**Install:** download [`recent-clips.widget.zip`](recent-clips.widget.zip), unzip it, and copy the folder into your widgets folder:

```bash
cp -R recent-clips.widget "$HOME/Library/Application Support/Übersicht/widgets/"
```

> **Privacy note:** this widget shows everything you copy on your desktop, including passwords and one‑time codes, and stores the last 20 in an unencrypted file (base64, easily decoded) until you restart. Don't use it if others can see your screen or you share your screen often.

## License

[MIT](LICENSE)
