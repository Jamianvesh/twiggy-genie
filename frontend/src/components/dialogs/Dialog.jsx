import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Modal shell: native <dialog>, title bar, close button and error line. */
export default function Dialog({ title, close, error, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={() => close(null)}>
      <div className="bar">
        <strong>{title}</strong>
        <div className="stretch" />
        <button aria-label="Close" onClick={() => close(null)}>
          <X />
        </button>
      </div>
      <div id="content">
        {children}
        <p role="alert" className="error">
          {error}
        </p>
      </div>
    </dialog>
  );
}
