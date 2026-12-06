import { run } from "uebersicht";

// Recent Clips — last 20 things you copied. Click one to copy it back.
export const refreshFrequency = 1000;

const MAX_CLIPS = 20;

// Each clip is stored as one base64 line, so multi-line text and special
// characters survive exactly. Clips are capped at 10,000 bytes each.
export const command = `
  hist="/tmp/ubersicht_clip_history.b64"
  touch "$hist"
  cur=$(pbpaste 2>/dev/null | head -c 10000 | base64 | tr -d '\\n')
  last=$(head -n 1 "$hist" 2>/dev/null)
  if [ -n "$cur" ] && [ "$cur" != "$last" ]; then
    { printf '%s\\n' "$cur"; grep -Fxv -- "$cur" "$hist" 2>/dev/null | head -n ${MAX_CLIPS - 1}; } > "$hist.tmp"
    mv "$hist.tmp" "$hist"
  fi
  cat "$hist"
`;

export const initialState = { output: "", copied: -1 };

export const updateState = (event, state) => {
  switch (event.type) {
    case "UB/COMMAND_RAN":
      return event.error ? state : { ...state, output: event.output };
    case "COPIED":
      return { ...state, copied: event.idx };
    case "CLEAR_COPIED":
      return { ...state, copied: -1 };
    default:
      return state;
  }
};

const decode = (b64) => {
  try {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch (e) {
    return "";
  }
};

// base64 only contains A-Z a-z 0-9 + / = so it is safe inside single quotes
const isSafeB64 = (s) => /^[A-Za-z0-9+/=]+$/.test(s);

const copyBack = (b64, idx, dispatch) => {
  if (!isSafeB64(b64)) return;
  run(`printf '%s' '${b64}' | base64 -D | pbcopy`).then(() => {
    dispatch({ type: "COPIED", idx });
    setTimeout(() => dispatch({ type: "CLEAR_COPIED" }), 1200);
  });
};

export const className = `
  bottom: 48px;
  right: 48px;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif;
  color: #ffffff;
  -webkit-font-smoothing: antialiased;

  .panel {
    display: flex;
    flex-direction: column;
    width: 300px;
    max-height: 380px;
    padding: 10px 6px 8px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.32);
    border: 1px solid rgba(255, 255, 255, 0.12);
    filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.3));
    box-sizing: border-box;
  }
  .head {
    display: flex;
    justify-content: space-between;
    padding: 0 6px 6px 0;
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.45);
  }
  .list {
    overflow-y: auto;
    padding-right: 6px;
  }
  .list::-webkit-scrollbar { width: 4px; }
  .list::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 2px; }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 6px;
    margin: 0 -6px;
    border-radius: 6px;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.62);
    cursor: pointer;
  }
  .row:first-child { color: rgba(255, 255, 255, 0.94); font-weight: 500; }
  .row:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
  .text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hint {
    font-size: 9px;
    letter-spacing: 0.08em;
    color: rgba(255, 255, 255, 0.35);
    opacity: 0;
  }
  .row:hover .hint { opacity: 1; }
  .done { opacity: 1; color: #6ee7b7; }
`;

export const render = ({ output, copied }, dispatch) => {
  const clips = (output || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_CLIPS)
    .map((b64) => ({ b64, text: decode(b64).replace(/\s+/g, " ").trim() }))
    .filter((c) => c.text);

  if (clips.length === 0) return null;

  return (
    <div className="panel">
      <div className="head">
        <span>Recent Clips</span>
        <span>{clips.length}</span>
      </div>
      <div className="list">
        {clips.map((clip, idx) => (
          <div
            key={clip.b64}
            className="row"
            title="Click to copy"
            onClick={() => copyBack(clip.b64, idx, dispatch)}
          >
            <span className="text">{clip.text}</span>
            <span className={copied === idx ? "hint done" : "hint"}>
              {copied === idx ? "COPIED" : "COPY"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
