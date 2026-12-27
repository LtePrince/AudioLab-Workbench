import { AlertCircle, LoaderCircle } from "lucide-react";
export function Notice({
  error,
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <p role="alert" className="notice">
      <AlertCircle size={16} />
      <span>{error}</span>
      {retry && (
        <button className="text-action" onClick={retry} type="button">
          重试
        </button>
      )}
    </p>
  );
}
export function Loading({ label = "读取中" }: { label?: string }) {
  return (
    <p className="loading" role="status">
      <LoaderCircle className="spin" size={18} />
      {label}
    </p>
  );
}
