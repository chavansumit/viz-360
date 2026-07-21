"use client";

import { useState } from "react";
import { X } from "lucide-react";

export type EntityValues = {
  title: string;
  description: string;
  duration?: number;
};

export function EntityDialog({
  title,
  submitLabel,
  initial,
  duration,
  onClose,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  initial: EntityValues;
  duration?: boolean;
  onClose: () => void;
  onSubmit: (values: EntityValues) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setSaving(true);
    setError("");
    try {
      await onSubmit(values);
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save changes.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div
      className="modal-backdrop entity-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div
        className="modal entity-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="entity-dialog-title"
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X size={17} />
        </button>
        <h2 id="entity-dialog-title">{title}</h2>
        <p>
          Changes are saved to this project and reflected in every preview and
          timeline.
        </p>
        <label className="field-label">
          Name
          <input
            autoFocus
            className="field"
            value={values.title}
            onChange={(event) =>
              setValues({ ...values, title: event.target.value })
            }
          />
        </label>
        <label className="field-label">
          Description
          <textarea
            className="field textarea"
            value={values.description}
            onChange={(event) =>
              setValues({ ...values, description: event.target.value })
            }
          />
        </label>
        {duration && (
          <label className="field-label compact">
            Duration (seconds)
            <input
              className="field"
              type="number"
              min="0.25"
              step="0.25"
              value={values.duration || 1}
              onChange={(event) =>
                setValues({ ...values, duration: Number(event.target.value) })
              }
            />
          </label>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="button primary"
            disabled={
              saving ||
              values.title.trim().length < 2 ||
              values.description.trim().length < 3
            }
            onClick={submit}
          >
            {saving ? "Saving…" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
