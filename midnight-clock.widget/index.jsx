export const refreshFrequency = 1000;

export const command = `
  printf '%s\n' "---CLOCK---"
  date '+%I|%M|%S|%p|%A|%-d|%B'
  printf '%s\n' "---BATT---"
  pmset -g batt
  printf '%s\n' "---WEATHER---"
  w_cache="/tmp/ubersicht_weather_cache.txt"
  now_ts=$(date +%s)
  w_ts=0
  if [ -f "$w_cache" ]; then
    w_ts=$(stat -f %m "$w_cache" 2>/dev/null || echo 0)
  fi
  w_age=$((now_ts - w_ts))
  if [ ! -f "$w_cache" ] || [ "$w_age" -gt 900 ] || [ ! -s "$w_cache" ]; then
    w=$(curl -s --max-time 3 "https://wttr.in/?format=%t|%C" 2>/dev/null | tr -d '+')
    if [ -n "$w" ] && ! printf '%s' "$w" | grep -qiE "unknown|sorry|html"; then
      printf '%s\n' "$w" > "$w_cache"
    fi
  fi
  cat "$w_cache" 2>/dev/null || true

  printf '%s\n' "---SYS---"
  s_cache="/tmp/ubersicht_sys_cache.txt"
  s_ts=0
  if [ -f "$s_cache" ]; then
    s_ts=$(stat -f %m "$s_cache" 2>/dev/null || echo 0)
  fi
  s_age=$((now_ts - s_ts))
  if [ ! -f "$s_cache" ] || [ "$s_age" -gt 3 ] || [ ! -s "$s_cache" ]; then
    # Wi-Fi SSID & RSSI (dBm)
    wifi_dev=$(networksetup -listallhardwareports 2>/dev/null | awk '/Wi-Fi|AirPort/{getline; print $2; exit}')
    ssid=""
    rssi=""
    if [ -n "$wifi_dev" ]; then
      ssid=$(ipconfig getsummary "$wifi_dev" 2>/dev/null | awk -F ' : ' '/ SSID /{print $2; exit}')
      if [ -z "$ssid" ] || [ "$ssid" = "<redacted>" ]; then
        ssid=$(networksetup -getairportnetwork "$wifi_dev" 2>/dev/null | sed -n 's/^Current Wi-Fi Network: //p')
      fi
      if [ -z "$ssid" ] || [ "$ssid" = "<redacted>" ]; then
        wifi_status=$(ifconfig "$wifi_dev" 2>/dev/null | awk '/status:/{print $2; exit}')
        if [ "$wifi_status" = "active" ]; then
          ssid="Wi-Fi Connected"
        fi
      fi

      rssi=$(system_profiler SPAirPortDataType 2>/dev/null | grep -oE 'Signal / Noise: -[0-9]+ dBm' | head -n 1 | grep -oE -- '-[0-9]+')
      if [ -z "$rssi" ]; then
        rssi=$(wdutil info 2>/dev/null | awk -F ':' '/RSSI/{gsub(/[^0-9-]/,"",$2); print $2; exit}')
      fi
    fi
    [ -z "$ssid" ] && ssid="Offline"

    # Audio Output
    audio=""
    if command -v SwitchAudioSource >/dev/null 2>&1; then
      audio=$(SwitchAudioSource -c 2>/dev/null)
    elif [ -x /opt/homebrew/bin/SwitchAudioSource ]; then
      audio=$(/opt/homebrew/bin/SwitchAudioSource -c 2>/dev/null)
    elif [ -x /usr/local/bin/SwitchAudioSource ]; then
      audio=$(/usr/local/bin/SwitchAudioSource -c 2>/dev/null)
    fi
    if [ -z "$audio" ]; then
      audio=$(system_profiler SPAudioDataType 2>/dev/null | awk '
        /^[[:space:]]{8}[^[:space:]]/ { name=$0; sub(/^[[:space:]]+/, "", name); sub(/:$/, "", name) }
        /Default Output Device: Yes/ { print name; exit }
      ')
    fi
    [ -z "$audio" ] && audio="Mac Speakers"

    # Connected Bluetooth devices & battery % from SPBluetoothDataType
    bt_info=$(system_profiler SPBluetoothDataType 2>/dev/null | awk '
      BEGIN { in_conn=0; dev=""; pct="" }
      /Connected:/ { in_conn=1; next }
      /Not Connected:/ { in_conn=0; next }
      in_conn && /^[[:space:]]{10}[^[:space:]].*:$/ {
        if (dev != "") {
          printf "%s=%s;", dev, pct
        }
        dev=$0
        sub(/^[[:space:]]+/, "", dev)
        sub(/:$/, "", dev)
        pct=""
      }
      in_conn && /(Battery Level|Battery Percent|Case Battery Level|Left Battery Level|Right Battery Level):/ {
        match($0, /[0-9]+%/)
        if (RLENGTH > 0) pct=substr($0, RSTART, RLENGTH)
      }
      END {
        if (dev != "") printf "%s=%s;", dev, pct
      }
    ')

    # Accessory power sources from pmset (includes many 3rd-party & HID devices)
    pm_acc=$(pmset -g accps 2>/dev/null | awk '
      /"[^"]+"/ && /[0-9]+%/ {
        name=$0
        sub(/.*"/, "", name)
        sub(/".*/, "", name)
        match($0, /[0-9]+%/)
        if (RLENGTH > 0 && name != "") {
          printf "%s=%s;", name, substr($0, RSTART, RLENGTH)
        }
      }
    ')

    # IORegistry fallback for BatteryPercent keys on connected peripherals
    io_pcts=$(ioreg -r -l 2>/dev/null | awk '
      /"Product" =/ { prod=$0; gsub(/.*"Product" = "|".*/, "", prod) }
      /"BatteryPercent[A-Za-z]*" =/ {
        match($0, /[0-9]+/)
        if (RLENGTH > 0 && prod != "") {
          printf "%s=%s%%;", prod, substr($0, RSTART, RLENGTH)
        }
      }
    ')

    printf '%s|%s|%s|%s|%s|%s\n' "$wifi_dev:$ssid" "$audio" "$bt_info" "$pm_acc" "$io_pcts" "$rssi" > "$s_cache"
  fi
  cat "$s_cache" 2>/dev/null || true
`;

export const className = `
  top: 64px;
  left: 64px;
  pointer-events: none;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif;
  color: #ffffff;
  -webkit-font-smoothing: antialiased;
`;

export const render = ({ output }) => {
  if (!output) return null;

  const clockSplit = output.split("---CLOCK---");
  if (clockSplit.length < 2) return null;

  const battSplit = clockSplit[1].split("---BATT---");
  const clockLine = (battSplit[0] || "").trim();

  const weatherSplit = (battSplit[1] || "").split("---WEATHER---");
  const battText = (weatherSplit[0] || "").trim();

  const sysSplit = (weatherSplit[1] || "").split("---SYS---");
  const weatherRaw = (sysSplit[0] || "").trim();
  const sysRaw = (sysSplit[1] || "").trim();

  const [
    hour = "",
    minute = "",
    second = "00",
    ampm = "",
    day = "",
    date = "",
    month = "",
  ] = clockLine.split("|");

  if (!hour) return null;

  const secNum = Math.min(59, Math.max(0, parseInt(second, 10) || 0));
  const secPct = (secNum / 59) * 100;

  const [tempRaw = "", condRaw = ""] = weatherRaw.split("|");
  const tempClean = tempRaw.trim();
  const condClean = condRaw.trim();
  const hasWeather = Boolean(tempClean && condClean);

  const [
    wifiRaw = "",
    audioRaw = "",
    btInfoRaw = "",
    pmAccRaw = "",
    ioPctsRaw = "",
    rssiRaw = "",
  ] = sysRaw.split("|");

  const wifiName = wifiRaw.includes(":")
    ? wifiRaw.split(":").slice(1).join(":").trim()
    : wifiRaw.trim();
  const audioName = audioRaw.trim();
  const isOffline = !wifiName || wifiName.toLowerCase() === "offline";

  // Convert RSSI (dBm) to 0-100% signal strength
  const rssiNum = parseInt(rssiRaw.trim(), 10);
  const hasSignal = !isOffline && !Number.isNaN(rssiNum);
  const wifiPct = hasSignal
    ? Math.min(100, Math.max(0, Math.round(2 * (rssiNum + 100))))
    : null;
  const wifiDisplay = !wifiName
    ? ""
    : wifiPct !== null
      ? `${wifiName} · ${wifiPct}%`
      : wifiName;

  // Collect connected Bluetooth devices and any reported battery %
  const btDevices = [];
  const seenNames = new Set();

  btInfoRaw
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .forEach((entry) => {
      const idx = entry.indexOf("=");
      if (idx === -1) return;
      const name = entry.slice(0, idx).trim();
      const pct = entry.slice(idx + 1).trim();
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());
      btDevices.push({ name, pct });
    });

  // Merge battery % from pmset -g accps and ioreg
  const extraBattEntries = `${pmAccRaw};${ioPctsRaw}`
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean);

  extraBattEntries.forEach((entry) => {
    const idx = entry.indexOf("=");
    if (idx === -1) return;
    const prod = entry.slice(0, idx).trim();
    const pct = entry.slice(idx + 1).trim();
    if (!pct || !prod) return;

    const prodLower = prod.toLowerCase();
    const match = btDevices.find(
      (d) =>
        d.name.toLowerCase().includes(prodLower) ||
        prodLower.includes(d.name.toLowerCase()),
    );

    if (match) {
      if (!match.pct) match.pct = pct;
    } else if (!seenNames.has(prodLower)) {
      seenNames.add(prodLower);
      btDevices.push({ name: prod, pct });
    }
  });

  // Attach battery % to active audio device if matched
  const audioLower = audioName.toLowerCase();
  const matchedAudioDev = btDevices.find(
    (d) =>
      d.name.toLowerCase().includes(audioLower) ||
      audioLower.includes(d.name.toLowerCase()),
  );
  const audioDisplay =
    matchedAudioDev && matchedAudioDev.pct
      ? `${audioName} · ${matchedAudioDev.pct}`
      : audioName;

  // Show other connected devices that report a battery %
  const otherBattDevices = btDevices.filter(
    (d) => d.pct && (!matchedAudioDev || d.name !== matchedAudioDev.name),
  );

  // Mac battery
  const pctMatch = battText.match(/(\d{1,3})%/);
  const hasBatt = Boolean(pctMatch);
  const battPct = hasBatt
    ? Math.min(100, Math.max(0, parseInt(pctMatch[1], 10)))
    : null;

  const lowerBatt = battText.toLowerCase();
  const isDischarging = /\bdischarging\b/.test(lowerBatt);
  const isCharged = /\bcharged\b/.test(lowerBatt);
  const isChargingState = /\bcharging\b/.test(lowerBatt) && !isDischarging;
  const isAcSource =
    /now drawing from 'ac power'/.test(lowerBatt) ||
    /\bac power\b/.test(lowerBatt) ||
    /\bac attached\b/.test(lowerBatt);

  const isPluggedIn =
    !isDischarging && (isAcSource || isChargingState || isCharged);
  const isFull =
    isCharged || (isPluggedIn && battPct !== null && battPct >= 100);
  const isLow = battPct !== null && battPct <= 20 && !isPluggedIn;

  const remMatch = battText.match(/(\d+:\d+)\s+remaining/i);
  const remTime = remMatch ? remMatch[1] : "";

  const battAccent = isPluggedIn
    ? "#6ee7b7"
    : isLow
      ? "#fb7185"
      : "rgba(255, 255, 255, 0.9)";

  const statusLabel = isFull
    ? "Charged"
    : isPluggedIn
      ? "Plugged In"
      : "Battery";

  let chargeLine = "";
  if (isFull) {
    chargeLine = "Plugged in · Full";
  } else if (isPluggedIn) {
    chargeLine = remTime ? `Plugged in · ${remTime} left` : "Plugged in";
  } else if (remTime) {
    chargeLine = `${remTime} left`;
  } else if (hasBatt) {
    chargeLine = "On battery";
  }

  return (
    <div
      style={{
        display: "inline-flex",
        flexDirection: "column",
        padding: "2px",
        maxWidth: "330px",
        pointerEvents: "none",
        filter: "drop-shadow(0 12px 30px rgba(0, 0, 0, 0.35))",
      }}
    >
      {/* Top Section: Clock + Spine + Date/Weather/Battery */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "stretch",
          gap: "20px",
        }}
      >
        {/* Left: Stacked Monolith Hours & Minutes */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            lineHeight: 0.86,
            fontSize: "92px",
            fontWeight: 200,
            letterSpacing: "-0.05em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span
            style={{
              background:
                "linear-gradient(180deg, #ffffff 30%, rgba(255, 255, 255, 0.78) 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            {hour}
          </span>
          <span
            style={{
              background:
                "linear-gradient(180deg, rgba(255, 255, 255, 0.92) 20%, rgba(255, 255, 255, 0.55) 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            {minute}
          </span>
        </div>

        {/* Center: Live 60-Second Vertical Gauge */}
        <div
          style={{
            width: "2px",
            background: "rgba(255, 255, 255, 0.16)",
            borderRadius: "2px",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: `${secPct}%`,
              background: "rgba(255, 255, 255, 0.88)",
              borderRadius: "2px",
              transition: "height 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </div>

        {/* Right: Metadata, Weather & Battery Column */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "3px 0",
            minWidth: "165px",
            maxWidth: "210px",
          }}
        >
          {/* Top: AM/PM + Live Seconds */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {ampm && (
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  letterSpacing: "0.18em",
                  padding: "2px 6px",
                  borderRadius: "4px",
                  background: "rgba(255, 255, 255, 0.16)",
                  color: "rgba(255, 255, 255, 0.95)",
                }}
              >
                {ampm}
              </span>
            )}
            <span
              style={{
                fontSize: "12px",
                fontWeight: 400,
                letterSpacing: "0.1em",
                color: "rgba(255, 255, 255, 0.5)",
              }}
            >
              :{second}
            </span>
          </div>

          {/* Middle: Day, Date & Weather */}
          <div style={{ margin: "10px 0" }}>
            <div
              style={{
                fontSize: "21px",
                fontWeight: 300,
                letterSpacing: "-0.01em",
                lineHeight: 1.1,
                color: "rgba(255, 255, 255, 0.96)",
              }}
            >
              {day}
            </div>
            <div
              style={{
                fontSize: "10px",
                fontWeight: 500,
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: "rgba(255, 255, 255, 0.58)",
                marginTop: "4px",
              }}
            >
              {date} {month}
            </div>
            {hasWeather && (
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 400,
                  letterSpacing: "0.04em",
                  color: "rgba(255, 255, 255, 0.78)",
                  marginTop: "6px",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {tempClean} · {condClean}
              </div>
            )}
          </div>

          {/* Bottom: Battery Readout, Bar & Charging Status */}
          {hasBatt && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "5px" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "10px",
                  fontWeight: 600,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: "rgba(255, 255, 255, 0.72)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span
                  style={{ display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <span
                    style={{
                      width: "5px",
                      height: "5px",
                      borderRadius: "50%",
                      background: battAccent,
                      boxShadow:
                        isPluggedIn || isLow ? `0 0 8px ${battAccent}` : "none",
                      transition:
                        "background-color 0.15s ease, box-shadow 0.15s ease",
                    }}
                  />
                  {statusLabel}
                </span>
                <span style={{ color: "rgba(255, 255, 255, 0.95)" }}>
                  {battPct}%
                </span>
              </div>

              <div
                style={{
                  width: "100%",
                  height: "3px",
                  background: "rgba(255, 255, 255, 0.16)",
                  borderRadius: "3px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${battPct}%`,
                    background: battAccent,
                    borderRadius: "3px",
                    transition: "width 0.15s ease, background-color 0.15s ease",
                  }}
                />
              </div>

              {chargeLine && (
                <div
                  style={{
                    fontSize: "10px",
                    fontWeight: 400,
                    letterSpacing: "0.03em",
                    color: isPluggedIn
                      ? "rgba(110, 231, 183, 0.95)"
                      : "rgba(255, 255, 255, 0.58)",
                    fontVariantNumeric: "tabular-nums",
                    lineHeight: 1.25,
                    transition: "color 0.15s ease",
                  }}
                >
                  {chargeLine}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Section: Wi-Fi, Audio & Connected Device Batteries */}
      {(wifiDisplay || audioDisplay || otherBattDevices.length > 0) && (
        <div
          style={{
            marginTop: "14px",
            paddingTop: "10px",
            borderTop: "1px solid rgba(255, 255, 255, 0.14)",
            display: "flex",
            flexDirection: "column",
            gap: "5px",
            fontSize: "10px",
            letterSpacing: "0.1em",
            color: "rgba(255, 255, 255, 0.72)",
          }}
        >
          {wifiDisplay && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.16em",
                  color: "rgba(255, 255, 255, 0.48)",
                  flexShrink: 0,
                }}
              >
                Wi-Fi
              </span>
              <span
                style={{
                  color: isOffline
                    ? "rgba(251, 113, 133, 0.9)"
                    : wifiPct !== null && wifiPct < 40
                      ? "rgba(251, 113, 133, 0.9)"
                      : "rgba(255, 255, 255, 0.9)",
                  fontWeight: 400,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {wifiDisplay}
              </span>
            </div>
          )}

          {audioDisplay && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.16em",
                  color: "rgba(255, 255, 255, 0.48)",
                  flexShrink: 0,
                }}
              >
                Audio
              </span>
              <span
                style={{
                  color: "rgba(255, 255, 255, 0.9)",
                  fontWeight: 400,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {audioDisplay}
              </span>
            </div>
          )}

          {otherBattDevices.map((dev) => (
            <div
              key={dev.name}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.16em",
                  color: "rgba(255, 255, 255, 0.48)",
                  flexShrink: 0,
                }}
              >
                BT
              </span>
              <span
                style={{
                  color: "rgba(255, 255, 255, 0.9)",
                  fontWeight: 400,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {dev.name} · {dev.pct}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
