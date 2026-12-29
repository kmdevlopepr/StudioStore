import { useRef, type ChangeEvent, type DragEvent, type ReactNode } from 'react';

interface FilePickerButtonProps {
  accept: string;
  disabled?: boolean;
  multiple?: boolean;
  className?: string;
  ariaLabel?: string;
  onFileSelect: (file: File) => void | Promise<void>;
  children: ReactNode;
}

/**
 * Reliable file picker button across Android WebView, iOS Safari, desktop browsers,
 * and embedded iframes. Uses an explicit button click forwarding to a hidden file
 * input (avoiding opacity-0 overlay bugs inside <label>), and resets the input value
 * only after the handler finishes so mobile WebViews never invalidate the File buffer.
 */
export function FilePickerButton({
  accept,
  disabled = false,
  multiple = false,
  className = '',
  ariaLabel,
  onFileSelect,
  children,
}: FilePickerButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleOpen = () => {
    if (disabled) return;
    const input = inputRef.current;
    if (!input) return;
    // Reset before opening so picking the same file twice still triggers onChange.
    input.value = '';
    input.click();
  };

  const handleChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await onFileSelect(file);
    } finally {
      input.value = '';
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={handleOpen}
        className={className}
      >
        {children}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleChange}
        className="sr-only"
      />
    </>
  );
}

interface FileDropzoneButtonProps {
  accept: string;
  disabled?: boolean;
  className?: string;
  onFileSelect: (file: File) => void | Promise<void>;
  children: ReactNode;
}

/**
 * Interactive drag-and-drop zone + click-to-browse trigger using an explicit hidden
 * input ref so Android WebView and desktop drag-and-drop both work reliably.
 */
export function FileDropzoneButton({
  accept,
  disabled = false,
  className = '',
  onFileSelect,
  children,
}: FileDropzoneButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleOpen = () => {
    if (disabled) return;
    const input = inputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  };

  const handleChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await onFileSelect(file);
    } finally {
      input.value = '';
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    await onFileSelect(file);
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className={className}
    >
      {children}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleChange}
        onClick={(e) => e.stopPropagation()}
        className="sr-only"
      />
    </div>
  );
}
