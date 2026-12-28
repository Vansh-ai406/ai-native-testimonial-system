import { Info } from "lucide-react";

interface DemoBannerProps {
  title?: string;
  message: string;
}

export function DemoBanner({ title = "Demo Preview Mode", message }: DemoBannerProps) {
  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-xl border border-blue-400/25 bg-blue-500/10 px-4 py-3 text-sm text-blue-100"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
      <div>
        <span className="font-semibold text-white">{title}:</span>{" "}
        <span className="text-slate-200">{message}</span>
      </div>
    </div>
  );
}
