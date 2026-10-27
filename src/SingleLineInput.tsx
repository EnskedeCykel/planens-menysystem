import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Group } from "../shared/model";

// Measure with the same CSS and unscaled column width used by the actual screen.
// The editor's input width and the preview's zoom do not change the content limit.
export function SingleLineInput({
  label,
  value,
  group,
  kind,
  onChange,
}: {
  label: string;
  value: string;
  group: Group;
  kind: "name" | "info";
  onChange: (value: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [limited, setLimited] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  function width(text: string) {
    if (!probe.current) return Infinity;
    probe.current.textContent = text;
    return probe.current.getBoundingClientRect().width;
  }
  function fits(text: string) {
    if (!field.current) return false;
    const style = getComputedStyle(field.current);
    const available =
      field.current.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight) -
      2;
    return (
      text.length <= 500 &&
      !/[\r\n\t\u2028\u2029]/.test(text) &&
      width(text) <= available
    );
  }
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (active) setTooLong(!fits(value));
    };
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
    };
  }, [value, group, kind]);
  return (
    <label htmlFor={id} className="line-input-label">
      {label}
      <input
        id={id}
        ref={input}
        aria-label={label}
        aria-describedby={id + "-limit"}
        aria-invalid={tooLong}
        value={value}
        onChange={(e) => {
          const candidate = e.target.value;
          // Allow shortening older content even when it still exceeds the new limit.
          if (
            fits(candidate) ||
            (candidate.length < value.length && width(candidate) < width(value))
          ) {
            onChange(candidate);
            setLimited(false);
          } else {
            setLimited(true);
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData
            .getData("text/plain")
            .replace(/[\r\n\t\u2028\u2029]+/g, " ");
          if (!text) return;
          const start = e.currentTarget.selectionStart ?? value.length;
          const end = e.currentTarget.selectionEnd ?? start;
          const before = value.slice(0, start),
            after = value.slice(end);
          let accepted = "";
          // Preserve selected-text replacement, the untouched suffix and whole graphemes.
          for (const { segment } of new Intl.Segmenter("sv", {
            granularity: "grapheme",
          }).segment(text)) {
            if (!fits(before + accepted + segment + after)) break;
            accepted += segment;
          }
          if (accepted || fits(before + after)) {
            onChange(before + accepted + after);
            requestAnimationFrame(() =>
              input.current?.setSelectionRange(
                start + accepted.length,
                start + accepted.length,
              ),
            );
          }
          setLimited(accepted.length < text.length);
        }}
      />
      <span
        id={id + "-limit"}
        className={`line-limit ${limited || tooLong ? "line-full" : ""}`}
        aria-live="polite"
      >
        {tooLong
          ? "Texten är för lång. Korta den till en rad."
          : limited
            ? "Raden är full"
            : "En rad på skärmen"}
      </span>
      <span className="line-width-probe layout-check" aria-hidden="true">
        <span ref={field} className={`board-field field-${group}`}>
          <span
            ref={probe}
            className={kind === "name" ? "dish-name" : "dish-info"}
          />
        </span>
      </span>
    </label>
  );
}
