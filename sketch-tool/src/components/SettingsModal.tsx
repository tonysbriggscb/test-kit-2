import { useState } from "react";

interface SettingsModalProps {
  apiKey: string;
  onApiKeyChange: (key: string) => void;
  onClose: () => void;
}

export function SettingsModal({
  apiKey,
  onApiKeyChange,
  onClose,
}: SettingsModalProps) {
  const [value, setValue] = useState(apiKey);
  const [visible, setVisible] = useState(false);

  const handleSave = () => {
    onApiKeyChange(value.trim());
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSave();
    if (e.key === "Escape") onClose();
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h2 style={styles.title}>Settings</h2>

        <label style={styles.label}>Anthropic API Key</label>
        <div style={styles.inputRow}>
          <input
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="sk-ant-..."
            style={styles.input}
            autoFocus
          />
          <button
            onClick={() => setVisible(!visible)}
            style={styles.toggleBtn}
            title={visible ? "Hide" : "Show"}
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>
        <p style={styles.hint}>
          Stored locally in your browser. Never sent anywhere except
          Anthropic's API via the dev proxy.
        </p>

        <div style={styles.actions}>
          <button onClick={onClose} style={styles.cancelBtn}>
            Cancel
          </button>
          <button onClick={handleSave} style={styles.saveBtn}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0, 0, 0, 0.6)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    background: "#131c2e",
    borderRadius: 12,
    padding: 28,
    width: 440,
    maxWidth: "90vw",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.4)",
  },
  title: {
    margin: 0,
    marginBottom: 20,
    fontSize: 18,
    fontWeight: 600,
    color: "#e0e0e0",
  },
  label: {
    display: "block",
    fontSize: 13,
    fontWeight: 500,
    color: "#aaa",
    marginBottom: 6,
  },
  inputRow: {
    display: "flex",
    gap: 8,
  },
  input: {
    flex: 1,
    padding: "10px 12px",
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    background: "#0d1117",
    color: "#e0e0e0",
    fontSize: 14,
    fontFamily: "monospace",
    outline: "none",
  },
  toggleBtn: {
    padding: "10px 14px",
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    background: "#0d1117",
    color: "#aaa",
    fontSize: 13,
    cursor: "pointer",
  },
  hint: {
    fontSize: 12,
    color: "#666",
    marginTop: 8,
    marginBottom: 24,
    lineHeight: 1.4,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
  },
  cancelBtn: {
    padding: "8px 18px",
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    background: "transparent",
    color: "#aaa",
    fontSize: 14,
    cursor: "pointer",
  },
  saveBtn: {
    padding: "8px 18px",
    borderRadius: 6,
    border: "none",
    background: "#2563eb",
    color: "#fff",
    fontSize: 14,
    fontWeight: 500,
    cursor: "pointer",
  },
};
