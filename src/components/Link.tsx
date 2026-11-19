export function Link({
  label,
  onGo,
  to,
}: {
  label: string;
  onGo: (t: string) => void;
  to: string;
}) {
  return (
    <button
      onClick={() => onGo(to)}
      className="text-xs font-semibold text-violet-600 hover:text-violet-700 transition-colors"
    >
      {label}
    </button>
  );
}
