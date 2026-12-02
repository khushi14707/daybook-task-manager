import { useEffect, useRef } from "react";
import { Bold, Italic, Underline, List, Heading2, Quote } from "lucide-react";

function RichTextEditor({ value, onChange, placeholder = "Start writing...", minHeight = 180 }) {
  const editorRef = useRef(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (value || "")) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value]);

  const exec = (cmd, arg = null) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    if (editorRef.current) {
      onChange?.(editorRef.current.innerHTML);
    }
  };

  return (
    <div className="rte-wrap">
      <div className="rte-toolbar">
        <button type="button" onClick={() => exec("bold")} title="Bold">
          <Bold size={14} />
        </button>
        <button type="button" onClick={() => exec("italic")} title="Italic">
          <Italic size={14} />
        </button>
        <button type="button" onClick={() => exec("underline")} title="Underline">
          <Underline size={14} />
        </button>
        <button type="button" onClick={() => exec("formatBlock", "h3")} title="Heading">
          <Heading2 size={14} />
        </button>
        <button type="button" onClick={() => exec("insertUnorderedList")} title="Bullet List">
          <List size={14} />
        </button>
        <button type="button" onClick={() => exec("formatBlock", "blockquote")} title="Quote">
          <Quote size={14} />
        </button>
      </div>
      <div
        ref={editorRef}
        className="rte-content"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        style={{ minHeight }}
        onInput={(e) => onChange?.(e.currentTarget.innerHTML)}
      />
    </div>
  );
}

export default RichTextEditor;
